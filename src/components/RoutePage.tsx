
"use client";

import { type FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import RefreshIcon from "@mui/icons-material/Refresh";
import ShareOutlinedIcon from "@mui/icons-material/ShareOutlined";
import SaveIcon from "@mui/icons-material/Save";
import TrainOutlinedIcon from "@mui/icons-material/TrainOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import { parsePinnedRoutes, routeFromSearch, routePairKey, stationCodePattern, validatedRoute, type Route } from "@/lib/routeSelection";
import { getJourneys, getJourneyDetails, JourneyDetails, JourneySummary } from "@/modules/getJourney/getJourneys";
import JourneyShare from "./JourneyShare";
import ThemeToggle from "./ThemeToggle";
import { journeyLink } from "@/lib/journeyLink";
import StationSelect, { stationName } from "./StationSelect";
import styles from "./RoutePage.module.css";

interface RoutePageProps {
    destination: string;
    origin: string;
}

interface RoutePreferences {
    route: Route;
    remember: boolean;
}

const preferencesKey = "trackside.preferences.v1";
const favouritesKey = "trackside.favourites.v1";
const pinnedRoutesKey = "trackside.pinnedRoutes.v1";
const favouritesLimit = 6;

function readStorage(key: string) {
    try {
        return window.localStorage.getItem(key) ?? "";
    } catch {
        return "";
    }
}

function subscribeToPreferences(notify: () => void) {
    const handleStorage = (event: StorageEvent) => {
        if (event.key === preferencesKey || event.key === favouritesKey || event.key === pinnedRoutesKey || event.key === null) notify();
    };
    window.addEventListener("storage", handleStorage);
    window.addEventListener("popstate", notify);
    return () => {
        window.removeEventListener("storage", handleStorage);
        window.removeEventListener("popstate", notify);
    };
}

function savedRoute(value: string | null): Route | null {
    if (!value) return null;
    try {
        const route: unknown = JSON.parse(value)?.route;
        return Array.isArray(route) && route.length === 2 ? validatedRoute(route[0], route[1]) : null;
    } catch {
        // Invalid stored preferences should not prevent the board from loading.
    }
    return null;
}

function parseFavourites(value: string) {
    try {
        const codes: unknown = JSON.parse(value);
        return Array.isArray(codes)
            ? [...new Set(codes.filter((code): code is string => typeof code === "string" && stationCodePattern.test(code)))].slice(0, favouritesLimit)
            : [];
    } catch {
        return [];
    }
}

export default function RoutePage({ destination, origin }: RoutePageProps) {
    const storedPreferences = useSyncExternalStore(subscribeToPreferences, () => readStorage(preferencesKey), () => null);
    const storedFavourites = useSyncExternalStore(subscribeToPreferences, () => readStorage(favouritesKey), () => "");
    const storedPins = useSyncExternalStore(subscribeToPreferences, () => readStorage(pinnedRoutesKey), () => "");
    const search = useSyncExternalStore(subscribeToPreferences, () => window.location.search, () => null);
    const sharedRoute = routeFromSearch(search);
    const [pinOverride, setPinOverride] = useState<Route[] | null>(null);
    const [recentStations, setRecentStations] = useState<string[] | null>(null);
    const restoredRoute = savedRoute(storedPreferences);
    const [preferences, setPreferences] = useState<RoutePreferences | null>(null);
    const [draft, setDraft] = useState<Route | null>(null);
    const [validation, setValidation] = useState("");
    const [storageError, setStorageError] = useState("");
    const { route, remember } = preferences ?? {
        route: sharedRoute ?? restoredRoute ?? [origin, destination],
        remember: !sharedRoute && restoredRoute !== null,
    };
    const [from, to] = route;
    const [draftFrom, draftTo] = draft ?? route;
    const ready = storedPreferences !== null && search !== null;
    const favourites = recentStations ?? parseFavourites(storedFavourites);
    const pins = pinOverride ?? parsePinnedRoutes(storedPins);
    const activePair = routePairKey(route);
    const activePinned = pins.some((pin) => routePairKey(pin) === activePair);

    function togglePin(pin: Route) {
        const key = routePairKey(pin);
        const existing = pins.some((item) => routePairKey(item) === key);
        const nextPins = existing ? pins.filter((item) => routePairKey(item) !== key) : [...pins, pin];
        try {
            window.localStorage.setItem(pinnedRoutesKey, JSON.stringify(nextPins));
            setStorageError("");
        } catch {
            setStorageError("This browser could not save your pinned routes.");
        }
        setPinOverride(nextPins);
    }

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
        if (sharedRoute) {
            const url = new URL(window.location.href);
            url.searchParams.set("from", next[0]);
            url.searchParams.set("to", next[1]);
            window.history.replaceState(window.history.state, "", url);
        }
        if (remember) {
            updatePreferences({ route: next, remember });
        } else {
            setPreferences({ route: next, remember });
        }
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
                <div className={styles.routeActions}>
                    {pins.length > 0 && <ul className={styles.routePins} aria-label="Pinned routes">
                        {pins.map((pin) => <li key={routePairKey(pin)} className={styles.routePin}>
                            <button type="button" onClick={() => showRoute(pin)}
                                aria-current={routePairKey(pin) === activePair ? "true" : undefined}>
                                {pin[0]} &harr; {pin[1]}
                            </button>
                            <button type="button" onClick={() => togglePin(pin)}
                                aria-label={"Remove pinned route " + pin[0] + " to " + pin[1]}>&times;</button>
                        </li>)}
                    </ul>}
                    <div className={styles.routeButtons}>
                        <button type="button" onClick={() => togglePin(route)} aria-pressed={activePinned} disabled={!ready}>Pin route</button>
                    </div>
                </div>
            </div>
            <div className={styles.headerControls}>
                <button type="button" className={styles.iconToggle + " " + styles.rememberToggle}
                    aria-label="Remember route" aria-pressed={remember}
                    title={remember ? "Stop remembering route" : "Remember route"} disabled={!ready}
                    onClick={() => updatePreferences({ route, remember: !remember })}>
                    <SaveIcon fontSize="small"/>
                </button>
                <ThemeToggle/>
            </div>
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


type BoardResult = { journeys: JourneySummary[]; updatedAt: number };
type DetailResult = JourneyDetails | { error: string };

function journeyKey(journey: JourneySummary) {
    return JSON.stringify([journey.uniqueIdentity, journey.scheduledDeparture]);
}

function DepartureBoard({ from, to, ready }: { from: string; to: string; ready: boolean }) {
    const [result, setResult] = useState<BoardResult | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [now, setNow] = useState(0);
    const [revision, setRevision] = useState(0);
    const [expanded, setExpanded] = useState<string | null>(null);
    const [sharing, setSharing] = useState<{ key: string; url: string } | null>(null);
    const [details, setDetails] = useState<Record<string, DetailResult>>({});
    const requestDetails = useRef<((journey: JourneySummary) => void) | null>(null);

    useEffect(() => {
        if (!result) return;
        const timer = window.setInterval(() => setNow(Date.now()), 10_000);
        return () => window.clearInterval(timer);
    }, [result]);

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
                if (controller.signal.aborted) return;
                const updatedAt = Date.now();
                setNow(updatedAt);
                setDetails({});
                setExpanded(null);
                setSharing(null);
                setResult({ journeys: [...journeys].sort((a, b) => departureOrder(a) - departureOrder(b)), updatedAt });
            })
            .catch((reason: unknown) => {
                if (!controller.signal.aborted) {
                    setError(reason instanceof Error ? reason.message : "Could not load train services.");
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => {
            requestDetails.current = null;
            controller.abort();
        };
    }, [from, to, ready, revision]);

    function refresh() {
        setLoading(true);
        setSharing(null);
        setExpanded(null);
        setError(null);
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

    function toggleShare(journey: JourneySummary) {
        const key = journeyKey(journey);
        if (sharing?.key === key) {
            setSharing(null);
            return;
        }
        setSharing({ key, url: journeyLink(window.location.origin, [from, to], journey) });
    }

    const journeys = result?.journeys ?? [];
    return <>
        <div className={styles.boardHeading}>
            <div>
                <h2>Departures</h2>
                <p>{from} &rarr; {to} &middot; Next hour</p>
                {result && <p className={styles.freshness}>
                    Updated {updatedAgo(now - result.updatedAt)}{loading ? " (refreshing)" : ""}
                </p>}
            </div>
            <button type="button" className={styles.refresh} onClick={refresh} disabled={loading}
                aria-label="Refresh departures" title="Refresh departures"><RefreshIcon/></button>
        </div>

        {!result && loading && <div className={styles.message} role="status">Finding your trains<span className={styles.loadingDot}>…</span></div>}
        {error && <div className={`${styles.message} ${styles.error}`} role="alert">
            {result ? "Refresh failed. Showing the last available departures. " : ""}{error}
            <button type="button" onClick={refresh}>Try again</button>
        </div>}
        {result && journeys.length === 0 && <div className={styles.message}>
            {error ? "The last update found no trains." : "No trains found in the next hour. Try checking again closer to departure."}
        </div>}

        {journeys.map((journey) => {
            const key = journeyKey(journey);
            const detail = details[key];
            const loadedDetail = detail && "stops" in detail ? detail : null;
            const isExpanded = expanded === key;
            const scheduledArrival = loadedDetail?.scheduledArrival ?? journey.scheduledArrival;
            const realtimeArrival = loadedDetail?.realtimeArrival ?? journey.realtimeArrival;
            const isSharing = sharing?.key === key;
            const duration = loadedDetail?.scheduledArrival ? loadedDetail.durationMinutes : journey.durationMinutes;
            const displayTime = departureTime(journey);
            return <article className={styles.service} key={key}>
                <div className={styles.serviceMain}>
                    <div className={styles.timeColumn}>
                        <span className={styles.departureTimes}>
                            {!journey.cancelled && journey.realtimeDeparture && journey.scheduledDeparture && journey.realtimeDeparture !== journey.scheduledDeparture
                                ? <s>{formatTime(journey.scheduledDeparture)}</s>
                                : <span className={styles.timePlaceholder} aria-hidden="true"/>}
                            <strong>{formatTime(displayTime)}</strong>
                        </span>
                        <span>{!journey.cancelled && journey.realtimeDeparture ? "Live time" : "Scheduled"}</span>
                    </div>
                    <div className={styles.serviceInfo}>
                        <h3>{journey.destination}</h3>
                        <p>{journey.operator || "Train service"}{journey.identity ? ` · ${journey.identity}` : ""}</p>
                    </div>
                    <div className={styles.platformColumn}>
                        <span>PLATFORM</span><strong>{!journey.cancelled && journey.platform || "—"}</strong>
                    </div>
                </div>
                <div className={styles.serviceFooter}>
                    <div className={styles.serviceFooterMeta}>
                        {journey.cancelled ? <span className={styles.cancelled}>Cancelled</span> :
                            <div className={styles.serviceTiming}>
                                <span className={journey.lateness !== null && journey.lateness > 0 ? styles.delayed : styles.onTime}>
                                    {journey.lateness === null ? "No delay information" : journey.lateness > 0 ? `${journey.lateness} min late` : journey.lateness < 0 ? `${Math.abs(journey.lateness)} min early` : "On time"}
                                </span>
                                <button type="button" className={styles.detailsButton} disabled={loading}
                                    onClick={() => toggleDetails(journey)} aria-expanded={isExpanded}>
                                    {isExpanded ? "Hide stops" : "View stops"}<span>{isExpanded ? "−" : "+"}</span>
                                </button>
                            </div>}
                        {!journey.cancelled && journey.previousPlatform && <span className={styles.platformChange}>Platform changed from {journey.previousPlatform}</span>}
                        {!journey.cancelled && (realtimeArrival || scheduledArrival) && <span className={styles.arrivalInfo}>
                            <span>{realtimeArrival ? "ARRIVES" : "SCHED ARR"}</span> <strong>{formatTime(realtimeArrival ?? scheduledArrival)}</strong>
                            {duration !== null && <small>· {formatDuration(duration)}</small>}
                        </span>}
                    </div>
                    {!journey.cancelled && <button type="button" className={styles.shareButton} disabled={loading}
                            aria-label="Share journey" title="Share journey" aria-expanded={isSharing}
                            onClick={() => toggleShare(journey)}><ShareOutlinedIcon/></button>}
                </div>
                {isSharing && <JourneyShare url={sharing.url} title={stationName(from) + " to " + stationName(to)}/>}
                {isExpanded && <div className={styles.stops}>
                    {!detail && <p className={styles.stopsMessage}>Loading calling points…</p>}
                    {detail && "error" in detail && <p className={styles.stopsMessage}>{detail.error} Close and reopen the stops to retry.</p>}
                    {detail && "stops" in detail && detail.stops.length === 0 && <p className={styles.stopsMessage}>Calling points for this route are unavailable.</p>}
                    {detail && "stops" in detail && detail.stops.map((stop, index) => <div className={styles.stop} key={`${stop.description}-${index}`}>
                        <span className={styles.stopMarkerSlot}>
                            {index === 0 ? <TrainOutlinedIcon titleAccess="From station"/>
                                : index === detail.stops.length - 1 ? <PlaceOutlinedIcon titleAccess="To station"/>
                                    : <span className={styles.stopMarker}/>}
                        </span>
                        <span className={styles.stopName}>{stop.description}{stop.displayAs && stop.displayAs !== "CALL" && stop.displayAs !== "PASS" ? <small>{stop.displayAs.toLowerCase()}</small> : null}</span>
                        <span className={styles.stopTime}>{formatTime(stop.realtimeTime ?? stop.scheduledTime)}</span>
                        {stop.platform && <span className={styles.stopPlatform}>P{stop.platform}</span>}
                    </div>)}
                </div>}
            </article>;
        })}
    </>;
}

function departureTime(journey: JourneySummary) {
    return journey.cancelled ? journey.scheduledDeparture : journey.realtimeDeparture ?? journey.scheduledDeparture;
}

function departureOrder(journey: JourneySummary) {
    const time = Date.parse(departureTime(journey) ?? "");
    return Number.isFinite(time) ? time : Number.MAX_SAFE_INTEGER;
}

function updatedAgo(milliseconds: number) {
    const seconds = Math.max(0, Math.floor(milliseconds / 1_000));
    if (seconds < 10) return "just now";
    if (seconds < 60) return Math.floor(seconds / 10) * 10 + " seconds ago";
    const minutes = Math.floor(seconds / 60);
    return minutes < 60 ? minutes + " min ago" : Math.floor(minutes / 60) + " hr ago";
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
