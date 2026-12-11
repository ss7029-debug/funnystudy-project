import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HeartIcon, LightBulbIcon } from "@heroicons/react/24/solid";
import { signOut } from "@/app/profile-actions";
import { ParticipantSidebar } from "@/components/ParticipantSidebar";
import { FunnyStudyHeader, FunnyStudyLogo } from "@/components/WelcomeHome";
import welcomeStyles from "@/components/WelcomeHome.module.css";
import { getParticipantNavProfile } from "@/lib/participant-nav-profile";
import styles from "./AboutPage.module.css";

export const metadata: Metadata = { title: "About FunnyStudy" };

const cards = [
  {
    title: "What is FunnyStudy?",
    description: "FunnyStudy is a platform for academic research about humor at Columbia University.",
    icon: "logo",
  },
  {
    title: "How does it work?",
    description: "Explore images and captions, like the ones you find funny, and select End Study to save your completion and see your humor stats.",
    icon: HeartIcon,
  },
  {
    title: "Why does it matter?",
    description: "Your responses contribute to academic research about humor. Participation is entirely voluntary.",
    icon: LightBulbIcon,
  },
] as const;

export default async function AboutPage() {
  const profile = await getParticipantNavProfile();
  if (!profile) redirect("/login");

  return (
    <div className={`${welcomeStyles.page} ${styles.page}`} data-document-page>
      <FunnyStudyHeader>
        <ParticipantSidebar current="about" {...profile} signOutAction={signOut} />
      </FunnyStudyHeader>
      <main className={styles.scroll}>
        <div className={styles.content}>
          <div className={styles.intro}>
            <h1>Behind the laughter.</h1>
            <p>Discover the research behind FunnyStudy.</p>
          </div>
          <div className={styles.cards}>
            {cards.map(({ title, description, icon: Icon }) => (
              <section className={styles.card} key={title}>
                {Icon === "logo" ? (
                  <FunnyStudyLogo className={styles.cardIcon} />
                ) : (
                  <Icon className={styles.cardIcon} aria-hidden="true" />
                )}
                <div>
                  <h2>{title}</h2>
                  <p>{description}</p>
                </div>
              </section>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
