
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getJourneys, getJourneyStops, JourneyStop, JourneySummary } from "@/modules/getJourney/getJourneys";
import styles from "./RoutePage.module.css";

interface RoutePageProps {
    destination: string;
    origin: string;
    title: string;
}

export default function RoutePage({destination, origin, title}: RoutePageProps) {
    const [route, setRoute] = useState<[string, string]>([origin, destination]);
    const [journeys, setJourneys] = useState<JourneySummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [expanded, setExpanded] = useState<string | null>(null);
    const [stops, setStops] = useState<Record<string, JourneyStop[]>>({});
    const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});
    const [loadingDetails, setLoadingDetails] = useState<string | null>(null);

    useEffect(() => {
        setLoading(true);
        setError(null);
        setExpanded(null);
        setStops({});
        getJourneys(route[0], route[1])
            .then(setJourneys)
            .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load train services."))
            .finally(() => setLoading(false));
    }, [route]);

    const flipDirection = () => setRoute(([from, to]) => [to, from]);

    const toggleDetails = async (identity: string) => {
        if (expanded === identity) {
            setExpanded(null);
            return;
        }
        setExpanded(identity);
        if (stops[identity]) return;
        setLoadingDetails(identity);
        setDetailErrors((current) => {
            const next = { ...current };
            delete next[identity];
            return next;
        });
        try {
            const journeyStops = await getJourneyStops(identity, route[0], route[1]);
            setStops((current) => ({ ...current, [identity]: journeyStops }));
        } catch (reason) {
            setDetailErrors((current) => ({
                ...current,
                [identity]: reason instanceof Error ? reason.message : "Could not load this train's stops.",
            }));
        } finally {
            setLoadingDetails(null);
        }
    };

    return <main className={styles.page}>
        <header className={styles.header}>
            <Link className={styles.brand} href="/" aria-label="Train Times home"><span className={styles.brandIcon}>↗</span> TRACKSIDE</Link>
            <span className={styles.headerTag}>LIVE TRAIN TIMES</span>
        </header>

        <section className={styles.intro}>
            <p className={styles.eyebrow}>{title === "Your" ? "YOUR ROUTE" : `${title.toUpperCase()}’S ROUTE`}</p>
            <h1>Make your<br/><span>next connection.</span></h1>
            <p className={styles.introText}>A clearer view of the trains running between your usual stations.</p>
        </section>

        <section className={styles.board} aria-label="Train services">
            <div className={styles.routeBar}>
                <div className={styles.station}><span className={styles.stationCode}>{route[0]}</span><span>From</span></div>
                <button className={styles.swap} onClick={flipDirection} aria-label="Swap route direction" title="Swap direction">⇄</button>
                <div className={`${styles.station} ${styles.stationRight}`}><span className={styles.stationCode}>{route[1]}</span><span>To</span></div>
            </div>

            <div className={styles.boardHeading}>
                <div><h2>Departures</h2><p>Services in the next hour</p></div>
                <div className={styles.live}><i/> LIVE</div>
            </div>

            {loading && <div className={styles.message}>Finding your trains<span className={styles.loadingDot}>…</span></div>}
            {!loading && error && <div className={`${styles.message} ${styles.error}`} role="alert">{error}<button onClick={() => setRoute((current) => [...current] as [string, string])}>Try again</button></div>}
            {!loading && !error && journeys.length === 0 && <div className={styles.message}>No trains found in the next hour. Try checking again closer to departure.</div>}

            {!loading && !error && journeys.map((journey) => {
                const isExpanded = expanded === journey.uniqueIdentity;
                const displayTime = journey.realtimeDeparture ?? journey.scheduledDeparture;
                return <article className={styles.service} key={journey.uniqueIdentity}>
                    <div className={styles.serviceMain}>
                        <div className={styles.timeColumn}>
                            <span className={styles.departureTimes}>
                                {journey.realtimeDeparture && journey.scheduledDeparture && journey.realtimeDeparture !== journey.scheduledDeparture
                                    ? <s>{formatTime(journey.scheduledDeparture)}</s>
                                    : <span className={styles.timePlaceholder} aria-hidden="true"/>}
                                <strong>{formatTime(displayTime)}</strong>
                            </span>
                            <span>{journey.realtimeDeparture ? "Live time" : "Scheduled"}</span>
                        </div>
                        <div className={styles.serviceInfo}>
                            <h3>{journey.destination}</h3>
                            <p>{journey.operator || "Train service"}{journey.identity ? ` · ${journey.identity}` : ""}</p>
                        </div>
                        <div className={styles.platformColumn}>
                            <span>PLATFORM</span><strong>{journey.platform || "—"}</strong>
                        </div>
                    </div>
                    <div className={styles.serviceFooter}>
                        <div className={styles.serviceFooterMeta}>
                            <span className={journey.lateness !== null && journey.lateness > 0 ? styles.delayed : styles.onTime}>
                                {journey.lateness === null ? "Live updates" : journey.lateness > 0 ? `${journey.lateness} min late` : journey.lateness < 0 ? `${Math.abs(journey.lateness)} min early` : "On time"}
                            </span>
                            <span className={styles.arrivalInfo}>
                                <span>{journey.realtimeArrival ? "ARRIVES" : "SCHED ARR"}</span> <strong>{formatTime(journey.realtimeArrival ?? journey.scheduledArrival)}</strong>
                                {journey.durationMinutes !== null && <small>· {formatDuration(journey.durationMinutes)}</small>}
                            </span>
                        </div>
                        <button className={styles.detailsButton} onClick={() => void toggleDetails(journey.uniqueIdentity)} aria-expanded={isExpanded}>
                            {isExpanded ? "Hide stops" : "View stops"}<span>{isExpanded ? "−" : "+"}</span>
                        </button>
                    </div>
                    {isExpanded && <div className={styles.stops}>
                        {loadingDetails === journey.uniqueIdentity && <p className={styles.stopsMessage}>Loading calling points…</p>}
                        {detailErrors[journey.uniqueIdentity] && <p className={styles.stopsMessage}>{detailErrors[journey.uniqueIdentity]} Close and reopen the stops to retry.</p>}
                        {stops[journey.uniqueIdentity]?.map((stop, index) => <div className={styles.stop} key={`${stop.description}-${index}`}>
                            <span className={styles.stopMarker}/>
                            <span className={styles.stopName}>{stop.description}{stop.displayAs && stop.displayAs !== "CALL" && stop.displayAs !== "PASS" ? <small>{stop.displayAs.toLowerCase()}</small> : null}</span>
                            <span className={styles.stopTime}>{formatTime(stop.realtimeTime ?? stop.scheduledTime)}</span>
                            {stop.platform && <span className={styles.stopPlatform}>P{stop.platform}</span>}
                        </div>)}
                    </div>}
                </article>;
            })}
            <div className={styles.boardNote}>Times and platforms are supplied by Realtime Trains and may change.</div>
        </section>
        <footer className={styles.footer}><span>BUILT FOR THE JOURNEY</span><span>UK RAIL · REALTIME TRAINS</span></footer>
    </main>;
}

function formatTime(value: string | null) {
    if (!value) return "—:—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).format(date);
}

function formatDuration(minutes: number) {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return hours > 0 ? `${hours}h ${remainingMinutes}m` : `${remainingMinutes} min`;
}
