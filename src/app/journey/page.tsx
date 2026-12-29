import type { Metadata } from "next";
import Link from "next/link";
import SharedJourney from "@/components/SharedJourney";
import ThemeToggle from "@/components/ThemeToggle";
import styles from "@/components/RoutePage.module.css";
import { journeyReference } from "@/lib/journeyLink";
import { validatedRoute } from "@/lib/routeSelection";
import stations from "@/lib/stations.json";

export const metadata: Metadata = {
    title: "Shared journey | Bill's Trains",
    robots: { index: false, follow: false },
};

type JourneyPageProps = {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function JourneyPage({ searchParams }: JourneyPageProps) {
    const query = await searchParams;
    const route = validatedRoute(query.from, query.to);
    const journey = journeyReference(query.service, query.departure);
    const names = route?.map((code) => stations.find(([stationCode]) => stationCode === code)?.[1] ?? code);

    return <main className={styles.page}>
        <header className={styles.header}>
            <div className={styles.heading}><h1>Bill&apos;s Trains</h1></div>
            <ThemeToggle/>
        </header>
        {route && journey && names
            ? <SharedJourney key={JSON.stringify([route, journey])} route={route} journey={journey} fromName={names[0]} toName={names[1]}/>
            : <section className={styles.sharedJourney} aria-label="Shared journey">
                <h2>Journey link unavailable</h2>
                <p>This link is missing valid train or station details.</p>
                <Link href="/">View departures</Link>
            </section>}
    </main>;
}
