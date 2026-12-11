import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const authOriginModule = loadModule("src/lib/auth-origin.ts");

// Exercise the real server pages and survey loader with controlled auth/data.
// Transpilation keeps this test independent of a running Next.js server or DB.
function loadModule(path, imports = {}) {
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: path,
  });
  const loadedModule = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : name === "@/lib/auth-origin" ? authOriginModule : name.endsWith("CategoryPage.module.css")
      ? { default: { page: "category-page-scope", navigation: "category-navigation-scope", account: "category-account-scope" } }
      : require(name),
    loadedModule,
    loadedModule.exports
  );
  return loadedModule.exports;
}

const backLinkModule = loadModule("src/components/BackLink.tsx");
const settingsModule = loadModule("src/lib/account-settings.ts");
const skips = loadModule("src/lib/demographic-skips.ts");
const urls = loadModule("src/lib/url.ts");
const captionOrderModule = loadModule("src/lib/study-caption-order.ts");
const studiesModule = loadModule("src/lib/studies.ts", {
  "@/lib/study-caption-order": captionOrderModule,
});
const participationModule = loadModule("src/lib/study-participation.ts");
const statsModule = loadModule("src/lib/study-stats.ts");
const completionStats = { likedCount: 1, viewedCount: 3, medianVoteTimeMs: 1200, medianNavigationTimeMs: 2000 };
const profileId = "participant-a";
const NullComponent = () => null;
const accountMenuModule = loadModule("src/components/AccountMenu.tsx", {
  "./BackLink": backLinkModule,
  "./theme/ThemeProvider": { useTheme: () => ({ theme: "light", resolvedTheme: "light", setTheme() {} }) },
  "./SubmitButton": { SubmitButton: NullComponent },
});

// Render real map/category views without a running server or database.
function createDashboardHarness() {
  let lastProps;
  const dashboard = loadModule("src/components/StudyDashboard.tsx", {
    "@/components/LocalDateTime": loadModule("src/components/LocalDateTime.tsx"),
    "./StudyCards.module.css": { default: { cards: "study-cards-scope", legend: "study-status-legend" } },
  });
  const Component = (props) => {
    lastProps = props;
    return dashboard.StudyDashboard(props);
  };
  return {
    Component,
    selectRows: dashboard.selectCategoryStudies,
    get studies() { return lastProps.studies; },
    render(studies = lastProps.studies, category = null) {
      return renderToStaticMarkup(require("react").createElement(Component, { studies, category }));
    },
    select(category) { return this.render(lastProps.studies, category); },
  };
}

function captionId(index) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function createCaptionScenario(count = 1205) {
  const mappings = Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    study_id: 1,
    caption_id: captionId(index + 1),
    studies: studyRow(1, { is_private: true }),
    captions: { id: captionId(index + 1), content: `Caption ${index + 1}`, images: null },
  }));
  const requests = [];
  let failTable = null;
  let signedIn = true;
  const tables = {
    study_caption_mappings: mappings,
    caption_votes: [{ profile_id: profileId, caption_id: captionId(1), is_from_study: true, vote_value: 1 }],
    caption_saves: [{ profile_id: profileId, caption_id: captionId(2) }],
  };
  const valueAt = (row, key) => key.split(".").reduce((value, part) => value?.[part], row);
  const client = {
    auth: { getUser: async () => ({ data: { user: signedIn ? { id: profileId } : null } }) },
    from(table) {
      const request = { table, selection: "", captionIds: null, from: 0, to: 999 };
      requests.push(request);
      const filters = [];
      const order = [];
      const query = {
        select(selection) {
          request.selection = selection;
          if (selection.includes("captions!inner")) filters.push((row) => Boolean(row.captions));
          return query;
        },
        eq(key, value) { filters.push((row) => valueAt(row, key) === value); return query; },
        gt(key, value) { filters.push((row) => valueAt(row, key) > value); return query; },
        in(key, values) {
          if (key === "caption_id") request.captionIds = [...values];
          filters.push((row) => values.includes(valueAt(row, key)));
          return query;
        },
        or(expression, { referencedTable }) {
          const alternatives = expression.split(",").map((condition) => {
            const [, key, operator, value] = condition.match(/^([^.]+)\.(lte|gte|is)\.(.+)$/);
            return (row) => {
              const actual = row[referencedTable][key];
              return operator === "is" ? actual === null : actual !== null &&
                (operator === "lte" ? actual <= value : actual >= value);
            };
          });
          filters.push((row) => alternatives.some((filter) => filter(row)));
          return query;
        },
        order(key) { order.push(key); return query; },
        range(from, to) { request.from = from; request.to = to; return query; },
        then(resolve, reject) {
          const data = tables[table].filter((row) => filters.every((filter) => filter(row)))
            .sort((a, b) => {
              for (const key of order) {
                if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
              }
              return 0;
            }).slice(request.from, request.to + 1);
          return Promise.resolve(failTable === table
            ? { data: null, error: { message: "Unavailable table" } }
            : { data, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
  const actions = loadModule("src/app/actions.ts", {
    "@/lib/studies": studiesModule,
    "@/lib/study-caption-order": captionOrderModule,
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/caption-images": { resolveStudyCaptionImageUrl: () => null },
    "@/lib/caption-votes": loadModule("src/lib/caption-votes.ts"),
    "@/lib/study-vote-history": {},
  });
  return {
    client, mappings, requests, actions,
    fail(table) { failTable = table; },
    signOut() { signedIn = false; },
    initial() {
      return studiesModule.fetchInitialActiveStudyCaptions(client, profileId, {
        includePrivateStudies: true, studyId: 1,
      });
    },
    next(captionIds, studyId = 1) {
      return actions.loadMoreCaptionVoteCaptions({ captionIds, includePrivateStudies: true, studyId });
    },
  };
}

test("the full study is shuffled before batching, with every caption delivered once and likes preserved", async (t) => {
  t.mock.method(Math, "random", () => 0.5);
  const scenario = createCaptionScenario();
  // Duplicate mappings must neither duplicate captions nor inflate progress.
  scenario.mappings.push({ ...scenario.mappings[0], id: 2000 });
  const initial = await scenario.initial();
  assert.equal(initial.error, null);
  assert.equal(initial.captionOrder.length, 1205);
  assert.equal(initial.captions.length, 60);
  assert.equal(initial.nextOffset, 60);
  assert.equal(scenario.requests.filter((request) => request.selection.includes("content")).length, 1);
  assert.equal(scenario.requests.find((request) => request.selection.includes("content")).captionIds.length, 60);
  assert.ok(initial.captions.some((caption) => Number(caption.id.slice(-12)) > 1000), "first batch draws from the entire study");
  assert.deepEqual(initial.captions.map((caption) => caption.id), initial.captionOrder.slice(0, 60));

  const allCaptions = [...initial.captions];
  for (let offset = initial.nextOffset; offset < initial.captionOrder.length; offset += 200) {
    const ids = initial.captionOrder.slice(offset, offset + 200);
    const page = await scenario.next(ids);
    assert.equal(page.success, true);
    assert.deepEqual(page.captions.map((caption) => caption.id), ids);
    assert.deepEqual(await scenario.next(ids), page, "retrying a batch keeps its order");
    allCaptions.push(...page.captions.map((caption) => ({
      ...caption, is_liked: caption.isLiked, is_saved: caption.isSaved,
    })));
  }
  assert.deepEqual(allCaptions.map((caption) => caption.id), initial.captionOrder);
  assert.equal(new Set(allCaptions.map((caption) => caption.id)).size, 1205);
  assert.equal(allCaptions.find((caption) => caption.id === captionId(1)).is_liked, true);
  assert.equal(allCaptions.find((caption) => caption.id === captionId(2)).is_saved, true);

  t.mock.method(Math, "random", () => 0.25);
  const reopened = await scenario.initial();
  assert.notDeepEqual(reopened.captionOrder, initial.captionOrder);
  assert.deepEqual([...reopened.captionOrder].sort(), [...initial.captionOrder].sort());
});

test("randomized batch loading stays scoped and keeps its snapshot when mappings change", async (t) => {
  t.mock.method(Math, "random", () => 0.5);
  const scenario = createCaptionScenario(65);
  const initial = await scenario.initial();
  const remaining = initial.captionOrder.slice(initial.nextOffset);
  scenario.mappings.splice(scenario.mappings.findIndex((row) => row.caption_id === remaining[0]), 1);
  scenario.mappings.push({
    ...scenario.mappings[0], id: 3000, caption_id: captionId(3000),
    captions: { id: captionId(3000), content: "Added after entry", images: null },
  });
  const page = await scenario.next(remaining);
  assert.deepEqual(page.captions.map((caption) => caption.id), remaining.slice(1));
  assert.deepEqual((await scenario.next(remaining, 2)).captions, []);
  scenario.mappings.forEach((row) => { row.studies.end_datetime_utc = "2000-01-01T00:00:00Z"; });
  assert.deepEqual((await scenario.next(remaining)).captions, []);
});

test("empty and small shuffled studies terminate, and load failures remain errors", async (t) => {
  const empty = await createCaptionScenario(0).initial();
  assert.deepEqual(empty, { captionOrder: [], captions: [], error: null, nextOffset: null });
  const small = await createCaptionScenario(3).initial();
  assert.equal(small.captions.length, 3);
  assert.equal(small.nextOffset, null);
  const scenario = createCaptionScenario(3);
  scenario.fail("study_caption_mappings");
  assert.ok((await scenario.initial()).error);
  scenario.fail("caption_votes");
  assert.ok((await scenario.initial()).error);
  t.mock.method(console, "error", () => {});
  assert.equal((await scenario.next([captionId(1)])).success, false);
});

test("batch actions reject invalid requests and signed-out users before querying captions", async () => {
  const scenario = createCaptionScenario(3);
  for (const ids of [[], null, [null], ["bad-id"], Array(201).fill(captionId(1))]) {
    assert.equal((await scenario.next(ids)).success, false);
  }
  assert.equal((await scenario.next([captionId(1)], null)).success, false);
  scenario.signOut();
  assert.equal((await scenario.next([captionId(1)])).success, false);
  assert.deepEqual(scenario.requests, []);
});

class Redirect extends Error {
  constructor(path) {
    super(path);
    this.path = path;
  }
}

function createScenario({
  answered = [], skipped, user = true, loadError = false,
  studies = [], studyLoadError = false,
  participations = [], participationLoadError = false,
  notificationPreferences = {}, notificationSkips, profileLoadError = false, exchangeError = false, authOriginEnvironment,
} = {}) {
  const dashboard = createDashboardHarness();
  const cookieValues = new Map();
  if (notificationSkips) cookieValues.set("notification_skips", notificationSkips);
  if (skipped) cookieValues.set(skips.DEMOGRAPHIC_SKIPS_COOKIE, skipped);
  const cookieStore = {
    get: (name) => cookieValues.has(name) ? { value: cookieValues.get(name) } : undefined,
    delete: (name) => cookieValues.delete(name),
  };
  const rows = {
    studies,
    study_participations: participations,
    profiles: [{ id: profileId, first_name: "Test", last_name: "Participant", is_superadmin: false, notify_new_study_email: false, notify_new_study_sms: false, notify_new_study_phone_call: false, ...notificationPreferences }],
    demographic_questions: [{ id: 1, question: "First question" }, { id: 2, question: "Second question" }],
    demographic_answers: [{ id: 1, answer: "First answer" }, { id: 2, answer: "Second answer" }],
    demographic_answer_question_mapping: [
      { id: 1, question_id: 1, answer_id: 1, display_order: 0, is_deleted: false },
      { id: 2, question_id: 2, answer_id: 2, display_order: 0, is_deleted: false },
    ],
    demographic_user_responses: answered.map((id) => ({
      user_id: profileId, answer_question_mapping_id: id,
    })),
  };
  let studyLoads = 0;
  const captionLoads = [];
  const client = {
    auth: {
      getUser: async () => ({ data: { user: user ? { id: profileId } : null } }),
      exchangeCodeForSession: async () => ({ error: exchangeError ? { message: "Failed login" } : null }),
    },
    from(table) {
      if (table === "studies") studyLoads += 1;
      const filters = [];
      const filterKeys = new Set();
      let orderBy;
      let pageRange;
      const result = () => {
        if (!rows[table] || (profileLoadError && table === "profiles") || (loadError && table.startsWith("demographic")) || (studyLoadError && table === "studies") || (participationLoadError && table === "study_participations")) {
          return { data: null, error: { message: "Unavailable table" } };
        }
        if (table === "demographic_user_responses" && filterKeys.has("profile_id")) {
          return { data: null, error: { message: "Unknown column" } };
        }
        const data = rows[table].filter((row) => filters.every((filter) => filter(row)));
        if (orderBy) data.sort((a, b) => a[orderBy] - b[orderBy]);
        return {
          data: pageRange ? data.slice(pageRange[0], pageRange[1] + 1) : data,
          error: null,
        };
      };
      const query = {
        select: () => query,
        in: (key, values) => { filters.push((row) => values.includes(row[key])); return query; },
        eq: (key, value) => {
          filterKeys.add(key);
          filters.push((row) => row[key] === value);
          return query;
        },
        or: (expression) => {
          const alternatives = expression.split(",").map((condition) => {
            const [, key, operator, value] = condition.match(/^([^.]+)\.(lte|gte|is)\.(.+)$/);
            if (operator === "is") return (row) => row[key] === null;
            return (row) => row[key] !== null && (operator === "lte" ? row[key] <= value : row[key] >= value);
          });
          filters.push((row) => alternatives.some((filter) => filter(row)));
          return query;
        },
        order: (key) => { orderBy = key; return query; },
        range: (from, to) => { pageRange = [from, to]; return query; },
        single: async () => ({ ...result(), data: result().data?.[0] ?? null }),
        maybeSingle: async () => ({ ...result(), data: result().data?.[0] ?? null }),
        then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject),
      };
      return query;
    },
  };
  const imports = {
    "@/components/BackLink": backLinkModule,
    "next/headers": { cookies: async () => cookieStore },
    "next/navigation": { redirect: (path) => { throw new Redirect(path); } },
    "next/server": { NextResponse: { redirect: (url, status) => ({ url, status, cookies: { set() {} } }) } },
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/study-participation": participationModule,
    "@/lib/auth-origin": { getAuthOrigin: (request) => authOriginModule.getAuthOrigin(request, authOriginEnvironment) },
    "@/lib/url": urls,
    "@/lib/account-settings": settingsModule,
    "@/lib/demographic-skips": skips,
    "@/app/profile-actions": { signOut: async () => {} },
    "@/components/StudyDashboard": { StudyDashboard: dashboard.Component },
    "@/components/ProgressMap.module.css": { default: { page: "progress-map-scope" } },
    "@/components/WelcomeHome.module.css": { default: { palette: "welcome-palette" } },
    "@/components/AccountMenu": accountMenuModule,
    "@/components/LocalDateTime": loadModule("src/components/LocalDateTime.tsx"),
    "@/components/CompleteProfileForm": { CompleteProfileForm: NullComponent },
    "@/components/StudyEasterEgg": { StudyEasterEgg: NullComponent },
    "@/components/PrivateStudyDisclaimer": loadModule("src/components/PrivateStudyDisclaimer.tsx"),
    "@/components/SubmitButton": loadModule("src/components/SubmitButton.tsx"),
    "@/components/theme/ThemeMenu": { ThemeMenu: NullComponent },
    "@/components/DemographicQuestionCard": { DemographicQuestionCard: NullComponent },
    "@/lib/caption-images": { resolveStudyCaptionImageUrl: () => null },
  };
  imports["@/lib/studies"] = {
    ...studiesModule,
    fetchInitialActiveStudyCaptions: async (_client, _profileId, scope) => {
      captionLoads.push(scope);
      return { captionOrder: [], captions: [], error: null, nextOffset: null };
    },
  };
  imports["@/lib/notification-preferences"] = loadModule("src/lib/notification-preferences.ts", imports);
  const demographics = loadModule("src/lib/demographics.ts", imports);
  imports["@/lib/demographics"] = demographics;
  imports["@/components/CaptionVoteSection"] = loadModule("src/components/CaptionVoteSection.tsx", {
    "./BackLink": backLinkModule,
    "./CaptionVoteFlow": { CaptionVoteFlow: NullComponent },
    "@/lib/study-participation": participationModule,
    "@/components/CompletedStudy": loadModule("src/components/CompletedStudy.tsx", {
      "@/lib/study-stats": statsModule,
      "./BackLink": backLinkModule,
    }),
  });
  imports["@/components/ParticipantSidebar"] = loadModule("src/components/ParticipantSidebar.tsx", {
    "./SubmitButton": { SubmitButton: NullComponent },
    "./PolicyLinks": loadModule("src/components/PolicyLinks.tsx"),
    "./theme/ThemeProvider": { useTheme: () => ({ theme: "light", resolvedTheme: "light", setTheme() {} }) },
    "./theme/ThemeSelector": { THEME_OPTIONS: [] },
    "./ParticipantSidebar.module.css": { default: {} },
  });
  imports["@/components/WelcomeHome"] = loadModule("src/components/WelcomeHome.tsx", {
    "./WelcomeHome.module.css": { default: { page: "welcome-page" } },
  });
  const home = loadModule("src/app/page.tsx", imports).default;
  return {
    dashboard,
    home,
    progress: () => home({ searchParams: Promise.resolve({ view: "progress" }) }),
    study: loadModule("src/app/study/[studyId]/page.tsx", imports).default,
    activeStudies: (now) => studiesModule.fetchPublicActiveStudyIdentities(client, now),
    survey: loadModule("src/app/demographics/page.tsx", imports).default,
    callback: loadModule("src/app/auth/callback/route.ts", imports).GET,
    get studyLoads() { return studyLoads; },
    captionLoads,
    cookieValues,
  };
}

test("an existing signed-in session with unanswered questions enters the survey before study loading", async () => {
  const scenario = createScenario();
  await assert.rejects(scenario.home({}), (error) => error instanceof Redirect && error.path === "/demographics?next=%2F");
  assert.equal(scenario.studyLoads, 0);
});

test("signed-out users still go to login", async () => {
  const scenario = createScenario({ user: false });
  await assert.rejects(scenario.home({}), (error) => error instanceof Redirect && error.path === "/login");
  assert.equal(scenario.studyLoads, 0);
});

test("only unanswered questions appear when no study is active", async () => {
  const scenario = createScenario({ answered: [1] });
  const page = await scenario.survey({});
  assert.deepEqual(page.props.children.props.questions.map((question) => question.id), ["2"]);
});

test("welcome follows onboarding and links to About without loading studies itself", async () => {
  const scenario = createScenario({ answered: [1, 2] });
  const welcome = renderToStaticMarkup(await scenario.home({}));
  assert.match(welcome, /<h1>Welcome!<\/h1>/);
  assert.match(welcome, /href="\/about"[^>]*>Explore FunnyStudy/);
  assert.match(welcome, /aria-current="page" href="\/"/);
  assert.match(welcome, /href="\/\?view=progress"[^>]*>/);
  assert.match(welcome, /href="\/notification-preferences"/);
  assert.match(welcome, /aria-label="Open navigation"/);
  assert.doesNotMatch(welcome, /Study categories|Your Study Stats/);
  assert.equal(scenario.studyLoads, 0);
  const progress = renderToStaticMarkup(await scenario.progress());
  assert.match(progress, /id="my-progress-heading"/);
  assert.doesNotMatch(progress, /<h1>Welcome!<\/h1>/);
});

test("answering one question and skipping the other does not create a redirect loop", async () => {
  const scenario = createScenario({ answered: [1], skipped: skips.encodeDemographicSkips(profileId, ["2"]) });
  await assert.rejects(scenario.survey({}), (error) => error instanceof Redirect && error.path === "/");
  assert.match(renderToStaticMarkup(await scenario.home({})), /<h1>Welcome!<\/h1>/);
});

test("skipping some questions still prompts for other unanswered questions", async () => {
  const scenario = createScenario({ skipped: skips.encodeDemographicSkips(profileId, ["1"]) });
  await assert.rejects(scenario.home({}), (error) => {
    if (!(error instanceof Redirect)) return false;
    const target = new URL(error.path, "https://example.test");
    return target.pathname === "/demographics" && target.searchParams.get("skipped") === "1";
  });
  const page = await scenario.survey({});
  assert.deepEqual(page.props.children.props.questions.map((question) => question.id), ["2"]);
});

test("another account's skip preferences do not hide this user's questions", async () => {
  const scenario = createScenario({ skipped: skips.encodeDemographicSkips("different-participant", ["1", "2"]) });
  await assert.rejects(scenario.home({}), (error) => error instanceof Redirect && error.path.startsWith("/demographics?"));
});

test("a fresh login clears skips and asks previously skipped questions again", async () => {
  const scenario = createScenario({ skipped: skips.encodeDemographicSkips(profileId, ["1", "2"]) });
  const response = await scenario.callback(new Request("https://example.test/auth/callback?code=test-code"));
  assert.equal(response.url.pathname, "/demographics");
  assert.equal(scenario.cookieValues.has(skips.DEMOGRAPHIC_SKIPS_COOKIE), false);
});

test("login prompts NULL notifications before demographics and preserves a direct study destination", async () => {
  const scenario = createScenario({ notificationPreferences: { notify_new_study_sms: null } });
  const response = await scenario.callback(new Request("https://example.test/auth/callback?code=test-code&next=/study/42"));
  assert.equal(response.url.pathname, "/notification-preferences");
  assert.equal(response.url.searchParams.get("next"), "/study/42");
  assert.equal(response.status, 303);
  assert.equal(scenario.studyLoads, 0);
});

test("a fresh successful login clears notification skips and asks skipped NULL choices again", async () => {
  const cookie = encodeURIComponent(JSON.stringify({ profileId, preferences: ["notify_new_study_email"] }));
  const scenario = createScenario({ answered: [1, 2], notificationSkips: cookie, notificationPreferences: { notify_new_study_email: null } });
  assert.match(renderToStaticMarkup(await scenario.home({})), /<h1>Welcome!<\/h1>/);
  const response = await scenario.callback(new Request("https://example.test/auth/callback?code=test-code"));
  assert.equal(response.url.pathname, "/notification-preferences");
  assert.equal(scenario.cookieValues.has("notification_skips"), false);
});

test("home prompts unanswered notifications even with no active studies", async () => {
  const scenario = createScenario({ answered: [1, 2], notificationPreferences: { notify_new_study_phone_call: null } });
  await assert.rejects(scenario.home({}), (error) => error.path === "/notification-preferences?next=%2F");
  assert.equal(scenario.studyLoads, 0);
});

test("failed login retains notification skips and unavailable preference data fails open", async (t) => {
  t.mock.method(console, "error", () => {});
  const cookie = encodeURIComponent(JSON.stringify({ profileId, preferences: ["notify_new_study_email"] }));
  const failed = createScenario({ exchangeError: true, notificationSkips: cookie });
  assert.equal((await failed.callback(new Request("https://example.test/auth/callback?code=invalid"))).url.pathname, "/login");
  assert.equal(failed.cookieValues.get("notification_skips"), cookie);
  const unavailable = createScenario({ answered: [1, 2], profileLoadError: true });
  assert.equal((await unavailable.callback(new Request("https://example.test/auth/callback?code=test-code"))).url.pathname, "/");
});

test("the login callback keeps unsafe or recursive next paths on the application", async () => {
  const scenario = createScenario({ answered: [1, 2] });
  for (const next of ["//evil.test", "/\\evil.test", "/notification-preferences/"]) {
    const response = await scenario.callback(new Request(`https://example.test/auth/callback?code=test-code&next=${encodeURIComponent(next)}`));
    assert.equal(response.url.pathname, "/");
    assert.notEqual(response.url.hostname, "evil.test");
  }
});

test("unavailable survey data fails open without a survey/home redirect loop", async (t) => {
  t.mock.method(console, "error", () => {});
  const scenario = createScenario({ loadError: true });
  assert.match(renderToStaticMarkup(await scenario.home({})), /<h1>Welcome!<\/h1>/);
});

function studyRow(id, overrides = {}) {
  return {
    id, slug: `study-${id}`, description: `Description for study ${id}`,
    is_private: false, start_datetime_utc: null, end_datetime_utc: null,
    ...overrides,
  };
}

test("home lists public studies across all dates after demographics and links to each study's caption route", async () => {
  const past = new Date(Date.now() - 86_400_000).toISOString();
  const future = new Date(Date.now() + 86_400_000).toISOString();
  const scenario = createScenario({
    answered: [1, 2],
    studies: [
      studyRow(1, { start_datetime_utc: past, end_datetime_utc: future }),
      studyRow(2, { is_private: true }),
      studyRow(3, { start_datetime_utc: future }),
      studyRow(4, { end_datetime_utc: past }),
      studyRow(5, { slug: " ", description: null }),
      studyRow(6, { is_private: null }),
    ],
  });
  const html = renderToStaticMarkup(await scenario.progress());
  assert.match(html, /id="my-progress-heading"/);
  assert.doesNotMatch(html, /<li(?: [^>]*)?>|href="\/study\//);
  const categoryHtml = renderToStaticMarkup(await scenario.home({ searchParams: Promise.resolve({ category: "active" }) }));
  assert.match(categoryHtml, /href="\/study\/1"[^>]*><div class="progress-card-heading"[^>]*><h2[^>]*>Study 1</);
  assert.match(categoryHtml, /href="\/study\/5"[^>]*><div class="progress-card-heading"[^>]*><h2[^>]*>Study 2</);
  assert.doesNotMatch(categoryHtml, /Description for study 1/);
  assert.deepEqual([...categoryHtml.matchAll(/dateTime="([^"]+)"/g)].map((match) => match[1]), [past, future]);
  assert.doesNotMatch(categoryHtml, /UTC<\/time>|AM<\/time>|PM<\/time>/);
  assert.match(categoryHtml, /No start date/);
  assert.match(categoryHtml, /No end date/);
  assert.deepEqual([...categoryHtml.matchAll(/href="(\/study\/\d+)"/g)].map((match) => match[1]), ["/study/1", "/study/5"]);
  assert.equal(scenario.studyLoads, 2);
  assert.deepEqual(scenario.captionLoads, [], "captions only load after choosing a study");

  const page = await scenario.study({ params: Promise.resolve({ studyId: "1" }) });
  const studyContent = page.props.children.find((child) => child?.props?.id === "numeric-study-content");
  assert.equal(studyContent.props.children.props.studyId, 1);
  assert.equal(scenario.captionLoads.length, 1);
  assert.ok(scenario.captionLoads.every((scope) => scope.studyId === 1));
  const studyHtml = renderToStaticMarkup(page);
  assert.match(studyHtml, /No captions available for this study/);
  assert.match(studyHtml, /href="\/\?view=progress"[^>]*><svg[^>]*>.*?<\/svg><span>Back to studies<\/span><\/a>/);
  assert.doesNotMatch(studyHtml, /No studies available|No studies available/);
});

test("only private studies leave all four progress-map counts at zero", async () => {
  const scenario = createScenario({
    answered: [1, 2],
    studies: [
      studyRow(1, { is_private: true }),
      studyRow(2, { is_private: true }),
    ],
  });
  const html = renderToStaticMarkup(await scenario.progress());
  assert.match(html, /aria-label="Study categories"/);
  assert.equal([...html.matchAll(/class="progress-node-count">0</g)].length, 4);
  assert.doesNotMatch(html, /href="\/study\//);
});

test("active study windows include their boundaries and allow an open start or end", async () => {
  const now = new Date("2026-09-25T12:00:00.000Z");
  const atBoundary = now.toISOString();
  const scenario = createScenario({ studies: [
    studyRow(1, { start_datetime_utc: atBoundary, end_datetime_utc: atBoundary }),
    studyRow(2, { start_datetime_utc: atBoundary }),
    studyRow(3, { end_datetime_utc: atBoundary }),
    studyRow(4),
    studyRow(5, { start_datetime_utc: "2026-09-25T12:00:00.001Z" }),
    studyRow(6, { end_datetime_utc: "2026-09-25T11:59:59.999Z" }),
  ] });
  const result = await scenario.activeStudies(now);
  assert.equal(result.error, null);
  assert.deepEqual(result.studies.map((study) => study.id), [1, 2, 3, 4]);
});

test("a failed study lookup shows a load error instead of claiming there are no active studies", async (t) => {
  t.mock.method(console, "error", () => {});
  const scenario = createScenario({ answered: [1, 2], studyLoadError: true });
  const html = renderToStaticMarkup(await scenario.progress());
  assert.match(html, /couldn&#x27;t load studies/);
  assert.doesNotMatch(html, /No studies available/);
});

test("malformed skip cookies are ignored", () => {
  for (const value of [undefined, "not-json", "%", "null", '{"questionIds":[]}']) {
    assert.deepEqual(skips.readDemographicSkips(value, profileId), []);
  }
});

test("home marks only the current user's started-and-ended studies Completed", async () => {
  const scenario = createScenario({
    answered: [1, 2], studies: [studyRow(1), studyRow(2), studyRow(3)],
    participations: [
      { profile_id: profileId, study_id: 1, started_at: "2026-10-01T12:00:00Z", ended_at: "2026-10-01T13:00:00Z" },
      { profile_id: profileId, study_id: 2, started_at: "2026-10-01T12:00:00Z", ended_at: null },
      { profile_id: "someone-else", study_id: 3, started_at: "2026-10-01T12:00:00Z", ended_at: "2026-10-01T13:00:00Z" },
    ],
  });
  const html = renderToStaticMarkup(await scenario.progress());
  assert.doesNotMatch(html, /<li(?: [^>]*)?>/);
  const activeHtml = scenario.dashboard.select("Active");
  const cards = [...activeHtml.matchAll(/<li(?: [^>]*)?>(.*?)<\/li>/g)].map((match) => match[1]);
  assert.equal(cards.length, 2);
  assert.ok(cards.every((card) => card.includes("Active")));
  assert.deepEqual(scenario.dashboard.studies.map(({ id, status }) => [id, status]), [[1, "Completed"], [2, "Active"], [3, "Active"]]);
  const completedHtml = scenario.dashboard.select("Completed");
  assert.match(completedHtml, /href="\/study\/1"/);
  assert.doesNotMatch(completedHtml, /href="\/study\/[23]"/);
});

test("reopening a completed study shows saved stats without loading captions or offering start/end", async () => {
  const scenario = createScenario({
    studies: [studyRow(1)],
    participations: [{ profile_id: profileId, study_id: 1, started_at: "2026-10-01T12:00:00Z", ended_at: "2026-10-01T13:00:00Z", completion_stats: completionStats }],
  });
  const html = renderToStaticMarkup(await scenario.study({ params: Promise.resolve({ studyId: "1" }) }));
  assert.match(html, /Study Completed/);
  assert.match(html, /Study Stats/);
  assert.match(html, /33.3%/);
  assert.match(html, /1,200 ms/);
  assert.match(html, /2,000 ms/);
  assert.doesNotMatch(html, /Start Study|Continue Study|End Study|No captions/);
  assert.deepEqual(scenario.captionLoads, []);
});

test("completed studies still show stats after expiration; unfinished studies stay expired", async () => {
  const studies = [studyRow(1, { end_datetime_utc: new Date(Date.now() - 86_400_000).toISOString() })];
  const completed = createScenario({ studies, participations: [
    { profile_id: profileId, study_id: 1, started_at: "2026-01-01T12:00:00Z", ended_at: "2026-01-01T13:00:00Z", completion_stats: completionStats },
  ] });
  const html = renderToStaticMarkup(await completed.study({ params: Promise.resolve({ studyId: "1" }) }));
  assert.match(html, /Study Stats/);
  assert.doesNotMatch(html, /expired|Start Study|End Study/);
  assert.deepEqual(completed.captionLoads, []);
  const unfinished = createScenario({ studies });
  assert.match(renderToStaticMarkup(await unfinished.study({ params: Promise.resolve({ studyId: "1" }) })), /this study is expired/);
});

test("stats validation rejects incomplete or invalid data and keeps real zero values", () => {
  for (const invalid of [null, {}, [], { ...completionStats, likedCount: 4 },
    { ...completionStats, viewedCount: -1 }, { ...completionStats, medianVoteTimeMs: Infinity },
    { ...completionStats, medianNavigationTimeMs: 1.5 }]) {
    assert.equal(statsModule.parseStudyStats(invalid), null);
  }
  const zero = { likedCount: 0, viewedCount: 0, medianVoteTimeMs: null, medianNavigationTimeMs: 0 };
  assert.deepEqual(statsModule.parseStudyStats(zero), zero);
});

test("progress lookup failures are visible and do not open an untracked study", async (t) => {
  t.mock.method(console, "error", () => {});
  const scenario = createScenario({ answered: [1, 2], studies: [studyRow(1)], participationLoadError: true });
  const home = renderToStaticMarkup(await scenario.progress());
  assert.match(home, /couldn&#x27;t load your study completion status/);
  assert.doesNotMatch(home, /href="\/study\/1"/);
  const study = renderToStaticMarkup(await scenario.study({ params: Promise.resolve({ studyId: "1" }) }));
  assert.match(study, /couldn&#x27;t load your study progress/);
  assert.deepEqual(scenario.captionLoads, []);
});

test("study participation actions authenticate, validate, propagate failures, and refresh home", async (t) => {
  t.mock.method(console, "error", () => {});
  let signedIn = true;
  let fail = false;
  const calls = [];
  const revalidated = [];
  const participation = { profile_id: profileId, study_id: 1, started_at: "2026-10-01T12:00:00Z", ended_at: null };
  const actions = loadModule("src/app/study/actions.ts", {
    "@/lib/study-stats": statsModule,
    "next/cache": { revalidatePath: (path) => revalidated.push(path) },
    "@/lib/supabase/server": { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: signedIn ? { id: profileId } : null } }) },
      rpc: (name, args) => {
        calls.push({ name, args });
        return { single: async () => fail ? { data: null, error: { message: "offline" } } : { data: participation, error: null } };
      },
    }) },
  });
  for (const id of [0, -1, 1.2, NaN, Infinity, "1"]) {
    assert.equal((await actions.startStudy(id)).success, false);
  }
  signedIn = false;
  assert.equal((await actions.endStudy(1, completionStats)).success, false);
  assert.deepEqual(calls, []);
  signedIn = true;
  assert.equal((await actions.endStudy(1, { ...completionStats, likedCount: 4 })).success, false);
  assert.deepEqual(calls, []);
  fail = true;
  assert.equal((await actions.startStudy(1)).success, false);
  assert.deepEqual(revalidated, []);
  fail = false;
  assert.deepEqual(await actions.startStudy(1), { success: true, participation });
  assert.deepEqual(await actions.endStudy(1, completionStats), { success: true, participation });
  assert.deepEqual(calls.slice(1), [
    { name: "start_study", args: { p_study_id: 1 } },
    { name: "end_study", args: { p_study_id: 1, p_completion_stats: completionStats } },
  ]);
  assert.deepEqual(revalidated, ["/", "/"]);
});


test("dashboard statuses respect priority, inclusive boundaries, and missing dates", () => {
  const now = new Date("2026-11-06T12:00:00.000Z");
  const past = "2026-11-06T11:59:59.999Z";
  const future = "2026-11-06T12:00:00.001Z";
  const completed = { started_at: past, ended_at: now.toISOString() };
  const status = (overrides, participation) => participationModule.getStudyStatus(studyRow(1, overrides), participation, now);
  assert.equal(status({ end_datetime_utc: past }, completed), "Completed");
  assert.equal(status({ start_datetime_utc: future }, completed), "Completed");
  assert.equal(status({ end_datetime_utc: past, start_datetime_utc: future }), "Missed");
  assert.equal(status({ end_datetime_utc: past }, { started_at: past, ended_at: null }), "Missed");
  assert.equal(status({ end_datetime_utc: past }, { started_at: null, ended_at: past }), "Missed");
  assert.equal(status({ start_datetime_utc: future }), "Upcoming");
  assert.equal(status({ start_datetime_utc: now.toISOString(), end_datetime_utc: now.toISOString() }), "Active");
  assert.equal(status({}), "Active");
  assert.equal(status({ start_datetime_utc: past }), "Active");
  assert.equal(status({ end_datetime_utc: future }), "Active");
});

test("past completions remain linked, while missed and upcoming cards have no links or arrows", async () => {
  const past = new Date(Date.now() - 86400000).toISOString();
  const future = new Date(Date.now() + 86400000).toISOString();
  const scenario = createScenario({ answered: [1, 2], studies: [
    studyRow(1, { end_datetime_utc: past }),
    studyRow(2, { end_datetime_utc: past }),
    studyRow(3, { start_datetime_utc: future }),
    studyRow(4),
  ], participations: [
    { profile_id: profileId, study_id: 1, started_at: past, ended_at: past },
    { profile_id: "another-participant", study_id: 2, started_at: past, ended_at: past },
  ] });
  renderToStaticMarkup(await scenario.progress());
  for (const [index, status] of ["Completed", "Missed", "Upcoming", "Active"].entries()) {
    const html = scenario.dashboard.select(status);
    const cards = [...html.matchAll(/<li(?: [^>]*)?>(.*?)<\/li>/g)].map((match) => match[1]);
    assert.equal(cards.length, 1);
    assert.match(html, /class="progress-study-total">Total Studies: 1<\/p>/);
    assert.match(cards[0], /<dt>Available From<\/dt>/);
    assert.match(cards[0], /<dt>Available Until<\/dt>/);
    assert.doesNotMatch(html, /<table|class="progress-table/);
    assert.doesNotMatch(html, /Back to My Progress/);
    assert.doesNotMatch(html, /class="progress-eyebrow"|Study Name/);
    assert.doesNotMatch(html.replace(/dateTime="[^"]*"/g, ""), /\d{1,2}:\d{2}|UTC|EST|EDT/);
    assert.match(cards[0], new RegExp(`>${status === "Missed" ? "Past Study" : status}<`));
    assert.match(cards[0], /<h2[^>]*>Study 1(?:<|<\/)/);
    if (status === "Completed" || status === "Active") {
      assert.match(cards[0], new RegExp(`href="/study/${index + 1}"`));
    } else {
      assert.doesNotMatch(cards[0], /<a |progress-card-arrow|tabindex|role="button"/);
    }
  }
});

test("participation failures do not invent statuses or show clickable cards", async (t) => {
  t.mock.method(console, "error", () => {});
  const scenario = createScenario({ answered: [1, 2], studies: [studyRow(1)], participationLoadError: true });
  const html = renderToStaticMarkup(await scenario.progress());
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, /Study categories|aria-pressed|<li(?: [^>]*)?>|href="\/study\//);
});

test("dashboard retrieves studies and current-user completions beyond the first API page", async () => {
  const studies = Array.from({ length: 1005 }, (_, index) => studyRow(index + 1));
  const scenario = createScenario({ answered: [1, 2], studies, participations: studies.map(({ id }) => ({
    profile_id: profileId, study_id: id, started_at: "2026-10-01T12:00:00Z", ended_at: "2026-10-01T13:00:00Z",
  })) });
  renderToStaticMarkup(await scenario.progress());
  assert.equal(scenario.dashboard.studies.length, 1005);
  const html = scenario.dashboard.select("Completed");
  assert.equal([...html.matchAll(/<li(?: [^>]*)?>/g)].length, 1005);
  assert.match(html, /class="progress-study-total">Total Studies: 1005<\/p>/);
  assert.equal([...html.matchAll(/class="progress-card-status">Completed</g)].length, 1005);
  assert.equal(scenario.studyLoads, 2);
});


test("progress map has accurate counts and category links, with no study list", () => {
  const dashboard = createDashboardHarness();
  const studies = [
    { ...studyRow(1), status: "Completed" },
    { ...studyRow(2, { start_datetime_utc: "2026-01-01T00:00:00Z", end_datetime_utc: "2027-01-01T00:00:00Z" }), status: "Active" },
    { ...studyRow(3), status: "Missed" },
    { ...studyRow(4), status: "Missed" },
    { ...studyRow(5), status: "Upcoming" },
  ];
  const initial = dashboard.render(studies);
  const links = [...initial.matchAll(/<a(.*?)<\/a>/g)].map((match) => match[0]);
  assert.equal(links.length, 4);
  for (const [index, [category, count]] of [["Completed", 1], ["Active", 1], ["Missed", 2], ["Upcoming", 1]].entries()) {
    assert.match(links[index], new RegExp(`href="/\\?category=${category.toLowerCase()}"`));
    assert.match(links[index], new RegExp(`>${category === "Missed" ? "Past Studies" : category}<`));
    assert.match(links[index], new RegExp(`class="progress-node-count">${count}<`));
  }
  assert.doesNotMatch(initial, /<li(?: [^>]*)?>|dateTime=|study-category-heading/);
  assert.match(initial, /progress-connector[^>]*aria-hidden="true"/);
  for (const category of ["Missed", "Completed", "Upcoming", "Active"]) {
    const html = dashboard.select(category);
    const heading = category === "Missed" ? "Past Studies" : `${category} Studies`;
    assert.match(html, new RegExp(`>${heading}<`));
    assert.doesNotMatch(html, /Back to My Progress/);
    assert.doesNotMatch(html, /aria-label="Study categories"/);
    const numbers = [...html.matchAll(/<h2[^>]*>Study (\d+)</g)].map((match) => Number(match[1]));
    assert.deepEqual(numbers, studies.filter((study) => study.status === category).map((_, index) => index + 1));
  }
  const active = dashboard.select("Active");
  assert.match(active, /dateTime="2026-01-01T00:00:00Z"/);
  assert.match(active, /dateTime="2027-01-01T00:00:00Z"/);
});

test("empty category views have helpful messages with navigation outside the grid", () => {
  const dashboard = createDashboardHarness();
  const map = dashboard.render([]);
  assert.equal([...map.matchAll(/class="progress-node-count">0</g)].length, 4);
  const messages = {
    Completed: "Your first finish is still ahead.",
    Active: "Nothing to rate just now.",
    Missed: "No past studies to show yet.",
    Upcoming: "Nothing on the horizon yet.",
  };
  for (const [category, message] of Object.entries(messages)) {
    const html = dashboard.select(category);
    assert.ok(html.includes(message));
    assert.match(html, /class="progress-study-total">Total Studies: 0<\/p>/);
    assert.doesNotMatch(html, /Back to My Progress/);
    assert.doesNotMatch(html, /<li(?: [^>]*)?>|href="\/study\//);
  }
});

test("category URLs open the right view and back links return to a list-free map", async () => {
  const scenario = createScenario({ answered: [1, 2], studies: [studyRow(1)] });
  for (const category of ["completed", "active", "missed", "upcoming"]) {
    const html = renderToStaticMarkup(await scenario.home({ searchParams: Promise.resolve({ category }) }));
    const heading = category === "missed" ? "Past Studies" : `${category[0].toUpperCase() + category.slice(1)} Studies`;
    assert.match(html, new RegExp(`>${heading}<`));
    assert.match(html, /href="\/\?view=progress"[^>]*>.*Back to My Progress/);
    assert.doesNotMatch(html, /aria-label="Study categories"/);
    assert.equal([...html.matchAll(/href="\/study\/1"/g)].length, category === "active" ? 1 : 0);
  }
  for (const category of ["invalid", "__proto__", "constructor", ["active", "missed"]]) {
    const html = renderToStaticMarkup(await scenario.home({ searchParams: Promise.resolve({ category }) }));
    assert.match(html, /id="my-progress-heading"/);
    assert.doesNotMatch(html, /<li(?: [^>]*)?>|study-category-heading/);
  }
  assert.deepEqual(scenario.captionLoads, []);
});


test("category cards preserve sequential numbers, original study links, dates and statuses", async () => {
  const scenario = createScenario({ answered: [1, 2], studies: [studyRow(91), studyRow(305), studyRow(407)] });
  const html = renderToStaticMarkup(await scenario.home({ searchParams: Promise.resolve({ category: "active" }) }));
  assert.deepEqual([...html.matchAll(/<h2[^>]*>Study (\d+)</g)].map((match) => Number(match[1])), [1, 2, 3]);
  for (const id of [91, 305, 407]) assert.match(html, new RegExp(`href="/study/${id}"`));
  assert.equal([...html.matchAll(/<dt>Available From<\/dt>/g)].length, 3);
  assert.equal([...html.matchAll(/<dt>Available Until<\/dt>/g)].length, 3);
  assert.equal([...html.matchAll(/class="progress-card-status">Active</g)].length, 3);
  assert.doesNotMatch(html, /<table|class="progress-eyebrow"/);
});

test("compact dates omit weekday labels and preserve timezone and original timestamps", () => {
  const { LocalDateTime } = loadModule("src/components/LocalDateTime.tsx");
  const React = require("react");
  const value = "2026-11-10T19:05:00Z";
  const full = renderToStaticMarkup(React.createElement(LocalDateTime, { value }));
  const compact = renderToStaticMarkup(React.createElement(LocalDateTime, { value, format: "compact" }));
  assert.match(full, /Tuesday/);
  assert.doesNotMatch(compact, /Tuesday/);
  assert.match(compact, /Nov 10, 2026/);
  assert.match(compact, /7:05 PM UTC/);
  assert.match(compact, /dateTime="2026-11-10T19:05:00Z"/);
});


test("Past Studies is the visible name for the existing missed category", () => {
  const dashboard = createDashboardHarness();
  const map = dashboard.render([{ ...studyRow(1), status: "Missed" }]);
  const link = map.match(/<a[^>]*href="\/\?category=missed"[^>]*>(.*?)<\/a>/)[1];
  assert.match(link, />Past Studies</);
  assert.match(link, /class="progress-node-count">1</);
  const past = dashboard.select("Missed");
  assert.match(past, /id="study-category-heading">Past Studies<\/h1>/);
  assert.match(past, />Past Study</);
  assert.doesNotMatch(past, /Missed Studies|href="\/study\/1"/);
  assert.equal(dashboard.studies[0].status, "Missed");
});


test("date-only formatting hides times and timezones without changing timestamps", () => {
  const { LocalDateTime } = loadModule("src/components/LocalDateTime.tsx");
  const React = require("react");
  const value = "2026-01-22T19:05:00Z";
  const html = renderToStaticMarkup(React.createElement(LocalDateTime, { value, format: "date" }));
  assert.equal(html, '<time dateTime="2026-01-22T19:05:00Z">Jan 22, 2026</time>');
});


test("past row labels require a matching unfinished start within valid availability bounds", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  const study = studyRow(91, { start_datetime_utc: "2026-11-01T00:00:00Z", end_datetime_utc: "2026-11-05T00:00:00Z" });
  const participation = { profile_id: profileId, study_id: 91, started_at: "2026-11-03T00:00:00Z", ended_at: null, completion_stats: null };
  const label = (row = participation, availability = study, at = now) => participationModule.getPastStudyRowLabel(availability, row, profileId, at);
  assert.equal(label(), "Missed");
  for (const started_at of [study.start_datetime_utc, study.end_datetime_utc]) assert.equal(label({ ...participation, started_at }), "Missed");
  assert.equal(label(participation, { ...study, start_datetime_utc: null }), "Missed");
  assert.equal(label(null), "Past");
  assert.equal(participationModule.getPastStudyRowLabel(study, undefined, profileId, now), "Past");
  for (const changes of [
    { profile_id: "another-participant" }, { study_id: 92 },
    { started_at: "2026-10-31T23:59:59Z" }, { started_at: "2026-11-05T00:00:01Z" },
    { started_at: "invalid" }, { started_at: "" },
    { ended_at: "2026-11-04T00:00:00Z" }, { ended_at: "invalid" },
    { completion_stats: completionStats },
  ]) assert.equal(label({ ...participation, ...changes }), "Past");
  for (const changes of [
    { end_datetime_utc: null }, { end_datetime_utc: "invalid" },
    { end_datetime_utc: now.toISOString() }, { end_datetime_utc: "2026-11-11T00:00:00Z" },
    { start_datetime_utc: "invalid" }, { start_datetime_utc: "2026-11-06T00:00:00Z" },
  ]) assert.equal(label(participation, { ...study, ...changes }), "Past");
  assert.equal(label(participation, study, new Date("invalid")), "Past");
});

test("ordinary creation dates and missing activity never establish Not Applicable or Missed", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  for (const created_at of ["2020-01-01T00:00:00Z", "2026-11-09T00:00:00Z", "invalid"]) {
    const study = { ...studyRow(1, { end_datetime_utc: "2026-11-05T00:00:00Z" }), created_at, created_datetime_utc: created_at };
    assert.equal(participationModule.getPastStudyRowLabel(study, null, profileId, now), "Past");
  }
});

test("home uses actual participation evidence for row labels without changing categories or counts", async () => {
  const start = new Date(Date.now() - 3 * 86400000).toISOString();
  const during = new Date(Date.now() - 2 * 86400000).toISOString();
  const end = new Date(Date.now() - 86400000).toISOString();
  const scenario = createScenario({ answered: [1, 2],
    studies: [1, 2, 3, 4, 5].map((id) => studyRow(id, { start_datetime_utc: start, end_datetime_utc: end })),
    participations: [
      { profile_id: profileId, study_id: 2, started_at: during, ended_at: null, completion_stats: null },
      { profile_id: profileId, study_id: 3, started_at: "2000-01-01T00:00:00Z", ended_at: null, completion_stats: null },
      { profile_id: "another-participant", study_id: 4, started_at: during, ended_at: null, completion_stats: null },
      { profile_id: profileId, study_id: 5, started_at: during, ended_at: end, completion_stats: completionStats },
    ],
  });
  const map = renderToStaticMarkup(await scenario.progress());
  const missedLink = map.match(/<a[^>]*href="\/\?category=missed"[^>]*>(.*?)<\/a>/)[1];
  assert.match(missedLink, />Past Studies</);
  assert.match(missedLink, /class="progress-node-count">4</);
  assert.deepEqual(scenario.dashboard.studies.map(({ status }) => status), ["Missed", "Missed", "Missed", "Missed", "Completed"]);
  const html = renderToStaticMarkup(await scenario.home({ searchParams: Promise.resolve({ category: "missed" }) }));
  const labels = [...html.matchAll(/class="progress-card-status"[^>]*>([^<]+)</g)].map((match) => match[1]);
  assert.deepEqual(labels, ["Past Study", "Missed", "Past Study", "Past Study"]);
  assert.match(html, />Past Studies</);
  assert.doesNotMatch(html, /class="progress-card-status">Not Applicable<|href="\/study\//);
  assert.deepEqual(scenario.captionLoads, []);
});

test("the cards render each past-study label without changing the Missed category count", () => {
  const dashboard = createDashboardHarness();
  // Presentation fixtures only; the production loader has no verified join-date source.
  const labels = ["Not Applicable", "Missed", "Past"];
  const studies = labels.map((pastStudyLabel, index) => ({ ...studyRow(index + 1), status: "Missed", pastStudyLabel }));
  const map = dashboard.render(studies);
  assert.match(map, /class="progress-node-count">3</);
  const table = dashboard.select("Missed");
  assert.deepEqual([...table.matchAll(/class="progress-card-status"[^>]*>([^<]+)</g)].map((match) => match[1]), ["Not Applicable", "Missed", "Past Study"]);
  assert.doesNotMatch(table, /href="\/study\//);
});


test("category presentation is applied directly to the rendered elements despite stale shared CSS", async () => {
  const dashboard = createDashboardHarness();
  dashboard.render([{ ...studyRow(1), status: "Active" }]);
  const html = dashboard.select("Active");
  assert.match(html, /class="progress-study-list study-cards-scope"/);
  assert.match(html, /progress-badge-active/);
  assert.doesNotMatch(html, /<table/);
  assert.doesNotMatch(html, /class="progress-back"/); // Navigation lives outside the narrow grid.
  assert.match(html, /class="progress-category-header" style="[^"]*text-align:center/);
  const scenario = createScenario({ answered: [1, 2], studies: [studyRow(1)] });
  const page = renderToStaticMarkup(await scenario.home({ searchParams: Promise.resolve({ category: "active" }) }));
  assert.match(page, /class="progress-content" style="[^"]*width:100%;padding-top:24px;padding-inline:clamp\(24px, 2vw, 32px\)/);
  const map = renderToStaticMarkup(await scenario.progress());
  assert.match(map, /class="progress-page progress-map-page progress-map-scope welcome-palette"/);
  assert.match(map, /<header[^>]*>.*FunnyStudy<\/span>.*<main id="home-content"/);
  assert.match(map, /class="progress-content">/);
  assert.doesNotMatch(map, /grid-template-columns:minmax|padding-top:24px/);
});


test("the progress tree keeps its original markup apart from the Past Studies label", () => {
  const baseline = execFileSync("git", ["show", "58c7ad3:src/components/StudyDashboard.tsx"], { encoding: "utf8" });
  const old = { exports: {} };
  const compiled = ts.transpileModule(baseline, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  new Function("require", "module", "exports", compiled)((name) => name === "@/components/LocalDateTime" ? loadModule("src/components/LocalDateTime.tsx") : require(name), old, old.exports);
  const studies = ["Completed", "Active", "Missed", "Upcoming"].map((status, index) => ({ ...studyRow(index + 1), status }));
  const expected = renderToStaticMarkup(require("react").createElement(old.exports.StudyDashboard, { studies }));
  assert.equal(createDashboardHarness().render(studies), expected.replace(">Missed<", ">Past Studies<"));
});

test("all six badge styles include a decorative icon and a readable text label", () => {
  const dashboard = createDashboardHarness();
  for (const [status, label, tone] of [["Completed", "Completed", "completed"], ["Active", "Active", "active"], ["Upcoming", "Upcoming", "upcoming"], ["Missed", "Missed", "missed"], ["Missed", "Past", "past"], ["Missed", "Not Applicable", "not-applicable"]]) {
    dashboard.render([{ ...studyRow(1), status, pastStudyLabel: label }]);
    const html = dashboard.select(status);
    assert.match(html, new RegExp(`progress-badge-${tone}`));
    assert.match(html, new RegExp(`class="progress-card-status">${label === "Past" ? "Past Study" : label}<`));
    assert.match(html, /aria-hidden="true"/);
    if (status === "Missed" || status === "Upcoming") assert.doesNotMatch(html, /href="\/study\//);
  }
});


test("every card icon has intrinsic and inline bounds even without its stylesheet", () => {
  const dashboard = createDashboardHarness();
  for (const [status, label] of [["Completed", "Completed"], ["Active", "Active"], ["Upcoming", "Upcoming"], ["Missed", "Past"], ["Missed", "Missed"], ["Missed", "Not Applicable"]]) {
    dashboard.render([{ ...studyRow(1), status, pastStudyLabel: label }]);
    const html = dashboard.select(status);
    const card = html.match(/<li[^>]*>(.*?)<\/li>/)[1];
    const icons = [...card.matchAll(/<svg[^>]*>/g)].map((match) => match[0]);
    assert.ok(icons.length >= 1);
    for (const icon of icons) {
      assert.match(icon, /width="18"/);
      assert.match(icon, /height="18"/);
      for (const bound of ["width:18px", "height:18px", "max-width:18px", "max-height:18px", "flex:0 0 18px"]) assert.ok(icon.includes(bound));
    }
    assert.match(card, /border-radius:1.2rem/);
    assert.match(card, /padding:1.2rem/);
    assert.match(card, /overflow-wrap:anywhere/);
    assert.match(card, /class="progress-card-heading" style="[^"]*display:flex/);
    assert.match(card, /class="progress-card-dates" style="[^"]*display:grid/);
    assert.match(card, /Available From/);
    assert.match(card, /Available Until/);
  }
});


test("status guide shows only relevant definitions and keeps them separate from results", () => {
  const dashboard = createDashboardHarness();
  for (const category of ["Completed", "Active", "Missed", "Upcoming"]) {
    dashboard.render([{ ...studyRow(1), status: category }]);
    const html = dashboard.select(category);
    const guide = html.match(/<aside[^>]*>(.*?)<\/aside>/)[1];
    assert.match(guide, /Study Status Guide/);
    assert.match(guide, /Understand what each status means for a study\./);
    const guideLabels = [...guide.matchAll(/<dt>.*?<\/svg>([^<]+)<\/dt>/g)].map((match) => match[1]);
    assert.deepEqual(guideLabels, category === "Missed" ? ["Past Study", "Missed", "Not Applicable"] : [category]);
    assert.equal([...guide.matchAll(/<svg[^>]*width="26"[^>]*height="26"/g)].length, guideLabels.length);
    if (category === "Missed") {
      assert.match(guide, /started while the study was available and did not finish/);
      assert.match(guide, /no verified unfinished start/);
      assert.match(guide, /Requires verified evidence that you were ineligible/);
    }
    assert.doesNotMatch(guide, /progress-card-status|href=|<li/);
    const actual = [...html.matchAll(/class="progress-card-status">([^<]+)</g)].map((match) => match[1]);
    assert.deepEqual(actual, [category === "Missed" ? "Past Study" : category]);
    assert.ok(html.indexOf("Total Studies: 1") < html.indexOf("<aside"));
    assert.ok(html.indexOf("</aside>") < html.indexOf('<ul class="progress-study-list'));
    const empty = dashboard.render([], category);
    assert.match(empty, /Study Status Guide/);
    assert.doesNotMatch(empty, /progress-card-status/);
  }
});

test("Iteration 4 sorting/filtering preserves original numbering, categories and input", () => {
  const { selectRows } = createDashboardHarness();
  const studies = [
    { ...studyRow(5), status: "Missed", pastStudyLabel: "Past", start_datetime_utc: "2026-02-01T00:00:00Z" },
    { ...studyRow(2), status: "Missed", pastStudyLabel: "Missed", start_datetime_utc: "2026-01-01T00:00:00Z" },
    { ...studyRow(3), status: "Active" },
    { ...studyRow(8), status: "Missed", pastStudyLabel: "Past", start_datetime_utc: null },
  ];
  const before = JSON.stringify(studies);
  const ids = (rows) => rows.map(({ study }) => study.id);
  assert.deepEqual(ids(selectRows(studies, "Missed")), [5, 2, 8]);
  assert.deepEqual(ids(selectRows(studies, "Missed", "oldest")), [2, 5, 8]);
  assert.deepEqual(ids(selectRows(studies, "Missed", "newest")), [5, 2, 8]);
  assert.deepEqual(ids(selectRows(studies, "Missed", "number")), [5, 2, 8]);
  const filtered = selectRows(studies, "Missed", "oldest", "Missed");
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].number, 2);
  assert.deepEqual(selectRows(studies, "Missed", "default", "Not Applicable"), []);
  assert.equal(JSON.stringify(studies), before);
});

test("card decoration follows the two rendered columns instead of study data", () => {
  const dashboard = createDashboardHarness();
  const studies = Array.from({ length: 4 }, (_, index) => ({ ...studyRow(index + 1), status: "Active" }));
  const html = dashboard.render(studies, "Active");
  assert.equal([...html.matchAll(/class="progress-study-card progress-study-card-link"/g)].length, 4);
  assert.doesNotMatch(html, /data-card-tone/);
  const css = readFileSync("src/components/StudyCards.module.css", "utf8");
  assert.match(css, /\.cards > li \{[^}]*--study-card-background: var\(--study-card-left\)/);
  assert.match(css, /\.cards > li:nth-child\(even\) \{ --study-card-background: var\(--study-card-right\)/);
});

test("category controls update the rendered results and clear an empty status filter", () => {
  const state = { default: "default", "All statuses": "All statuses" };
  const { StudyDashboard } = loadModule("src/components/StudyDashboard.tsx", {
    react: { ...require("react"), useState: (initial) => [state[initial], (value) => { state[initial] = value; }] },
    "@/components/LocalDateTime": loadModule("src/components/LocalDateTime.tsx"),
    "./StudyCards.module.css": { default: { cards: "study-cards-scope", legend: "study-status-legend", controls: "study-controls" } },
  });
  const studies = [
    { ...studyRow(1), status: "Missed", pastStudyLabel: "Past", start_datetime_utc: "2026-02-01T00:00:00Z" },
    { ...studyRow(2), status: "Missed", pastStudyLabel: "Missed", start_datetime_utc: "2026-01-01T00:00:00Z" },
  ];
  const render = () => StudyDashboard({ studies, category: "Missed" });
  const nodes = (tree) => !tree || typeof tree !== "object" ? [] : [tree, ...require("react").Children.toArray(tree.props?.children).flatMap(nodes)];
  let tree = render();
  const selects = nodes(tree).filter((node) => node.type === "select");
  selects[1].props.onChange({ target: { value: "Not Applicable" } });
  let html = renderToStaticMarkup(render());
  assert.match(html, /0 of 2 studies/);
  assert.match(html, /Total Studies: 2/);
  assert.match(html, /No studies match this status/);
  assert.doesNotMatch(html, /class="progress-card-status"/);
  nodes(render()).find((node) => node.type === "button").props.onClick();
  tree = render();
  nodes(tree).find((node) => node.type === "select").props.onChange({ target: { value: "oldest" } });
  html = renderToStaticMarkup(render());
  assert.match(html, /2 of 2 studies/);
  assert.ok(html.indexOf("Study 2") < html.indexOf("Study 1"));
  assert.doesNotMatch(html, /Clear filter/);
});


test("category controls have concise text, accessible labels and centered date arrows", () => {
  const dashboard = createDashboardHarness();
  const html = dashboard.render([{ ...studyRow(1), status: "Active" }], "Active");
  assert.match(html, /aria-label="Sort studies"/);
  assert.match(html, /aria-label="Filter by status"/);
  assert.match(html, /value="default" selected="">Sort by/);
  assert.match(html, />Newest</);
  assert.match(html, />Oldest</);
  assert.match(html, /role="status">1 of 1 studies/);
  assert.doesNotMatch(html, /Showing |<label|Current order|Newest first|Oldest first/);
  assert.match(html, /grid-template-columns:minmax\(0, 1fr\) 18px minmax\(0, 1fr\)/);
  assert.match(html, /align-self:start;justify-self:center;margin-top:1.65rem/);
});

test("category header precedes content in the document scroll layout", async () => {
  const scenario = createScenario({ answered: [1, 2], studies: Array.from({ length: 47 }, (_, i) => studyRow(i + 1, {
    start_datetime_utc: "2020-01-01T00:00:00Z", end_datetime_utc: "2020-02-01T00:00:00Z",
  })) });
  const html = renderToStaticMarkup(await scenario.home({ searchParams: Promise.resolve({ category: "missed" }) }));
  assert.match(html, /class="progress-page category-page-scope progress-map-scope welcome-palette" data-document-page="true"/);
  assert.ok(html.indexOf('<div class="account-navigation') < html.indexOf('<main id="home-content"'));
  assert.match(html, /class="account-navigation[^\"]*"[^>]*style="[^"]*flex:0 0 auto;position:relative;inset:auto;height:auto/);
  assert.match(html, /data-participant-nav="inline"/);
  assert.match(html, /Total Studies: 47/);
  assert.match(html, /47 of 47 studies/);
  assert.match(html, /Study Status Guide/);
  assert.equal([...html.matchAll(/class="progress-card-status"/g)].length, 47);
  assert.equal([...html.matchAll(/class="account-navigation /g)].length, 1);
  const css = readFileSync("src/components/CategoryPage.module.css", "utf8");
  assert.doesNotMatch(css, /height:\s*100dvh|overflow-y:\s*auto/);
  assert.doesNotMatch(css, /position:\s*(fixed|absolute)|margin[^;]*-\d/);
  const globalCss = readFileSync("src/app/globals.css", "utf8");
  assert.doesNotMatch(globalCss, /body\s+:is\(:has\(/);
});

test("callback preserves local and production origins through onboarding, success and failure", async (t) => {
  t.mock.method(console, "error", () => {});
  for (const [requestOrigin, authOriginEnvironment, expectedOrigin] of [
    ["http://localhost:3002", { NODE_ENV: "development" }, "http://localhost:3002"],
    ["http://localhost:3000", { NODE_ENV: "production", VERCEL_ENV: "production", NEXT_PUBLIC_SITE_URL: "http://localhost:3002" }, authOriginModule.PRODUCTION_AUTH_ORIGIN],
    [authOriginModule.PRODUCTION_AUTH_ORIGIN, { VERCEL: "1", NEXT_PUBLIC_SITE_URL: "https://evil.test" }, authOriginModule.PRODUCTION_AUTH_ORIGIN],
  ]) {
    for (const [options, expectedPath] of [
      [{ answered: [1, 2] }, "/study/42"],
      [{ answered: [] }, "/demographics"],
      [{ answered: [1, 2], notificationPreferences: { notify_new_study_email: null } }, "/notification-preferences"],
      [{ answered: [1, 2], exchangeError: true }, "/login"],
    ]) {
      const scenario = createScenario({ ...options, authOriginEnvironment });
      scenario.cookieValues.set("login_next", "/study/42");
      const result = await scenario.callback(new Request(`${requestOrigin}/auth/callback?code=fixture-code`, { headers: { "x-forwarded-host": "evil.test", "x-forwarded-proto": "http" } }));
      assert.equal(result.status, 303);
      assert.equal(result.url.origin, expectedOrigin);
      assert.equal(result.url.pathname, expectedPath);
      if (["/demographics", "/notification-preferences"].includes(expectedPath)) assert.equal(result.url.searchParams.get("next"), "/study/42");
    }
    for (const next of ["//evil.test", "/\\evil.test", "https://evil.test/", "/study/42"]) {
      const scenario = createScenario({ answered: [1, 2], authOriginEnvironment });
      const result = await scenario.callback(new Request(`${requestOrigin}/auth/callback?next=${encodeURIComponent(next)}`));
      assert.equal(result.url.origin, expectedOrigin);
      assert.equal(result.url.pathname, next === "/study/42" ? next : "/");
    }
  }
});
