
"use client";

import { type FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import RefreshIcon from "@mui/icons-material/Refresh";
import { getJourneys, getJourneyDetails, JourneyDetails, JourneySummary } from "@/modules/getJourney/getJourneys";
import StationSelect from "./StationSelect";
import styles from "./RoutePage.module.css";

interface RoutePageProps {
    destination: string;
    origin: string;
}

type Route = [from: string, to: string];

interface RoutePreferences {
    route: Route;
    remember: boolean;
}

const preferencesKey = "trackside.preferences.v1";
const favouritesKey = "trackside.favourites.v1";
const favouritesLimit = 6;
const stationCode = /^[A-Z0-9]{3,8}$/;

function readPreferences() {
    try {
        return window.localStorage.getItem(preferencesKey) ?? "";
    } catch {
        return "";
    }
}

function subscribeToPreferences(notify: () => void) {
    const handleStorage = (event: StorageEvent) => {
        if (event.key === preferencesKey || event.key === favouritesKey || event.key === null) notify();
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
}

function savedRoute(value: string | null): Route | null {
    if (!value) return null;
    try {
        const route: unknown = JSON.parse(value)?.route;
        if (Array.isArray(route) && route.length === 2 &&
            route.every((code) => typeof code === "string" && stationCode.test(code)) &&
            route[0] !== route[1]) {
            return [route[0], route[1]];
        }
    } catch {
        // Invalid stored preferences should not prevent the board from loading.
    }
    return null;
}

function readFavourites() {
    try {
        return window.localStorage.getItem(favouritesKey) ?? "";
    } catch {
        return "";
    }
}

function parseFavourites(value: string) {
    try {
        const codes: unknown = JSON.parse(value);
        return Array.isArray(codes)
            ? [...new Set(codes.filter((code): code is string => typeof code === "string" && stationCode.test(code)))].slice(0, favouritesLimit)
            : [];
    } catch {
        return [];
    }
}

export default function RoutePage({ destination, origin }: RoutePageProps) {
    const storedPreferences = useSyncExternalStore(subscribeToPreferences, readPreferences, () => null);
    const storedFavourites = useSyncExternalStore(subscribeToPreferences, readFavourites, () => "");
    const [recentStations, setRecentStations] = useState<string[] | null>(null);
    const restoredRoute = savedRoute(storedPreferences);
    const [preferences, setPreferences] = useState<RoutePreferences | null>(null);
    const [draft, setDraft] = useState<Route | null>(null);
    const [validation, setValidation] = useState("");
    const [storageError, setStorageError] = useState("");
    const { route, remember } = preferences ?? { route: restoredRoute ?? [origin, destination], remember: restoredRoute !== null };
    const [from, to] = route;
    const [draftFrom, draftTo] = draft ?? route;
    const ready = storedPreferences !== null;
    const favourites = recentStations ?? parseFavourites(storedFavourites);

    function updatePreferences(next: RoutePreferences) {
        setPreferences(next);
        try {
            if (next.remember) {
                window.localStorage.setItem(preferencesKey, JSON.stringify({ route: next.route }));
            } else {
                window.localStorage.removeItem(preferencesKey);
            }
            setStorageError("");
        } catch {
            setStorageError(next.remember ? "This browser could not save your route." : "This browser could not remove your saved route.");
        }
    }

    function showRoute(next: Route) {
        setDraft(null);
        setValidation("");
        updatePreferences({ route: next, remember });
    }

    function saveFavourites(updated: string[]) {
        setRecentStations(updated);
        try {
            window.localStorage.setItem(favouritesKey, JSON.stringify(updated));
        } catch {
            setStorageError("This browser could not save your favourite stations.");
        }
    }

    function rememberStations(next: Route) {
        saveFavourites([...new Set([...next, ...favourites])].slice(0, favouritesLimit));
    }

    function removeFavourite(code: string) {
        saveFavourites(favourites.filter((favourite) => favourite !== code));
    }

    function swapStations() {
        if (draft && (draftFrom !== from || draftTo !== to)) {
            setDraft([draftTo, draftFrom]);
            setValidation("");
        } else {
            showRoute([to, from]);
        }
    }

    function submitRoute(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (draftFrom === draftTo) {
            setValidation("Choose two different stations.");
        } else {
            const next: Route = [draftFrom, draftTo];
            showRoute(next);
            rememberStations(next);
        }
    }

    return <main className={styles.page}>
        <header className={styles.header}>
            <div className={styles.heading}>
                <h1>Bill&apos;s Trains</h1>
                <p>For when you’ve got a one-track mind.</p>
            </div>
            <label className={styles.remember}>
                <input type="checkbox" role="switch" checked={remember} disabled={!ready}
                    onChange={(event) => updatePreferences({ route, remember: event.target.checked })}/>
                Remember route
            </label>
        </header>

        <section className={styles.board} aria-label="Train services">
            <form className={styles.routeBar} onSubmit={submitRoute} aria-label="Choose stations">
                <StationSelect label="From" code={draftFrom} favourites={favourites} onRemoveFavourite={removeFavourite}
                    onChange={(code) => { setDraft([code, draftTo]); setValidation(""); }} disabled={!ready}/>
                <button type="button" className={styles.swap} onClick={swapStations}
                    aria-label="Swap route direction" title="Swap direction" disabled={!ready}>&#8644;</button>
                <StationSelect label="To" code={draftTo} favourites={favourites} onRemoveFavourite={removeFavourite}
                    onChange={(code) => { setDraft([draftFrom, code]); setValidation(""); }} disabled={!ready}/>
                <button className={styles.search} type="submit" disabled={!ready}>Show trains</button>
                {validation && <p role="alert">{validation}</p>}
            </form>
            {storageError && <p className={styles.message} role="status">{storageError}</p>}
            <DepartureBoard key={from + ":" + to} from={from} to={to} ready={ready}/>
            <div className={styles.boardNote}>Times and platforms are supplied by Realtime Trains and may change.</div>
        </section>
    </main>;
}


type BoardResult = { journeys: JourneySummary[] } | { error: string };
type DetailResult = JourneyDetails | { error: string };

function journeyKey(journey: JourneySummary) {
    return JSON.stringify([journey.uniqueIdentity, journey.scheduledDeparture]);
}

function DepartureBoard({ from, to, ready }: { from: string; to: string; ready: boolean }) {
    const [result, setResult] = useState<BoardResult | null>(null);
    const [revision, setRevision] = useState(0);
    const [expanded, setExpanded] = useState<string | null>(null);
    const [details, setDetails] = useState<Record<string, DetailResult>>({});
    const requestDetails = useRef<((journey: JourneySummary) => void) | null>(null);

    useEffect(() => {
        if (!ready) return;
        const controller = new AbortController();
        const requested = new Set<string>();

        requestDetails.current = (journey) => {
            const key = journeyKey(journey);
            if (controller.signal.aborted || requested.has(key)) return;
            requested.add(key);
            setDetails((current) => {
                if (!current[key]) return current;
                const next = { ...current };
                delete next[key];
                return next;
            });
            void getJourneyDetails(journey, from, to, controller.signal)
                .then((detail) => {
                    if (!controller.signal.aborted) setDetails((current) => ({ ...current, [key]: detail }));
                })
                .catch((reason: unknown) => {
                    if (controller.signal.aborted) return;
                    requested.delete(key);
                    const error = reason instanceof Error ? reason.message : "Could not load this train's stops.";
                    setDetails((current) => ({ ...current, [key]: { error } }));
                });
        };

        getJourneys(from, to, controller.signal)
            .then((journeys) => {
                if (!controller.signal.aborted) setResult({ journeys });
            })
            .catch((reason: unknown) => {
                if (!controller.signal.aborted) {
                    setResult({ error: reason instanceof Error ? reason.message : "Could not load train services." });
                }
            });
        return () => {
            requestDetails.current = null;
            controller.abort();
        };
    }, [from, to, ready, revision]);

    function refresh() {
        setResult(null);
        setExpanded(null);
        setDetails({});
        setRevision((current) => current + 1);
    }

    function toggleDetails(journey: JourneySummary) {
        const key = journeyKey(journey);
        if (expanded === key) {
            setExpanded(null);
        } else {
            setExpanded(key);
            requestDetails.current?.(journey);
        }
    }

    const error = result && "error" in result ? result.error : null;
    const journeys = result && "journeys" in result ? result.journeys : [];
    return <>
        <div className={styles.boardHeading}>
            <div><h2>Departures</h2><p>{from} &rarr; {to} &middot; Next hour</p></div>
            <button type="button" className={styles.refresh} onClick={refresh} disabled={!result}
                aria-label="Refresh departures" title="Refresh departures"><RefreshIcon/></button>
        </div>

        {!result && <div className={styles.message} role="status">Finding your trains<span className={styles.loadingDot}>…</span></div>}
        {result && error && <div className={`${styles.message} ${styles.error}`} role="alert">{error}<button onClick={refresh}>Try again</button></div>}
        {result && !error && journeys.length === 0 && <div className={styles.message}>No trains found in the next hour. Try checking again closer to departure.</div>}

        {journeys.map((journey) => {
            const key = journeyKey(journey);
            const detail = details[key];
            const loadedDetail = detail && "stops" in detail ? detail : null;
            const isExpanded = expanded === key;
            const scheduledArrival = loadedDetail?.scheduledArrival ?? journey.scheduledArrival;
            const realtimeArrival = loadedDetail?.realtimeArrival ?? journey.realtimeArrival;
            const duration = loadedDetail?.scheduledArrival ? loadedDetail.durationMinutes : journey.durationMinutes;
            const displayTime = journey.realtimeDeparture ?? journey.scheduledDeparture;
            return <article className={styles.service} key={key}>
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
                            {journey.lateness === null ? "No delay information" : journey.lateness > 0 ? `${journey.lateness} min late` : journey.lateness < 0 ? `${Math.abs(journey.lateness)} min early` : "On time"}
                        </span>
                        {(realtimeArrival || scheduledArrival) && <span className={styles.arrivalInfo}>
                            <span>{realtimeArrival ? "ARRIVES" : "SCHED ARR"}</span> <strong>{formatTime(realtimeArrival ?? scheduledArrival)}</strong>
                            {duration !== null && <small>· {formatDuration(duration)}</small>}
                        </span>}
                    </div>
                    <button className={styles.detailsButton} onClick={() => toggleDetails(journey)} aria-expanded={isExpanded}>
                        {isExpanded ? "Hide stops" : "View stops"}<span>{isExpanded ? "−" : "+"}</span>
                    </button>
                </div>
                {isExpanded && <div className={styles.stops}>
                    {!detail && <p className={styles.stopsMessage}>Loading calling points…</p>}
                    {detail && "error" in detail && <p className={styles.stopsMessage}>{detail.error} Close and reopen the stops to retry.</p>}
                    {detail && "stops" in detail && detail.stops.length === 0 && <p className={styles.stopsMessage}>Calling points for this route are unavailable.</p>}
                    {detail && "stops" in detail && detail.stops.map((stop, index) => <div className={styles.stop} key={`${stop.description}-${index}`}>
                        <span className={styles.stopMarker}/>
                        <span className={styles.stopName}>{stop.description}{stop.displayAs && stop.displayAs !== "CALL" && stop.displayAs !== "PASS" ? <small>{stop.displayAs.toLowerCase()}</small> : null}</span>
                        <span className={styles.stopTime}>{formatTime(stop.realtimeTime ?? stop.scheduledTime)}</span>
                        {stop.platform && <span className={styles.stopPlatform}>P{stop.platform}</span>}
                    </div>)}
                </div>}
            </article>;
        })}
    </>;
}

const londonTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

function formatTime(value: string | null) {
    if (!value) return "—:—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return londonTime.format(date);
}

function formatDuration(minutes: number) {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return hours > 0 ? `${hours}h ${remainingMinutes}m` : `${remainingMinutes} min`;
}
