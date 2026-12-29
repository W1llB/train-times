"use client";

import { useEffect, useState } from "react";
import RefreshIcon from "@mui/icons-material/Refresh";
import type { JourneyReference } from "@/lib/journeyLink";
import type { Route } from "@/lib/routeSelection";
import { getJourneyDetails, type JourneyDetails } from "@/modules/getJourney/getJourneys";
import styles from "./RoutePage.module.css";

const ukTime = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit", minute: "2-digit", timeZone: "Europe/London", timeZoneName: "short",
});
const ukDate = new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London",
});

function format(value: string | null, formatter: Intl.DateTimeFormat) {
    const date = new Date(value ?? "");
    return Number.isFinite(date.getTime()) ? formatter.format(date) : null;
}

export default function SharedJourney({ route, journey, fromName, toName }: {
    route: Route;
    journey: JourneyReference;
    fromName: string;
    toName: string;
}) {
    const [result, setResult] = useState<{ details: JourneyDetails; checked: number } | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);
    const [from, to] = route;
    const { uniqueIdentity, scheduledDeparture } = journey;

    useEffect(() => {
        const controller = new AbortController();
        getJourneyDetails({ uniqueIdentity, scheduledDeparture }, from, to, controller.signal)
            .then((details) => {
                if (!controller.signal.aborted) setResult({ details, checked: Date.now() });
            })
            .catch((reason: unknown) => {
                if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load train details.");
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [uniqueIdentity, scheduledDeparture, from, to, revision]);

    function refresh() {
        setLoading(true);
        setError("");
        setRevision((current) => current + 1);
    }

    const details = result?.details;
    const live = format(details?.realtimeArrival ?? null, ukTime);
    const scheduled = format(details?.scheduledArrival ?? null, ukTime);
    const departure = details?.realtimeDeparture ?? details?.scheduledDeparture ?? scheduledDeparture;
    const arrivalDate = format(details?.realtimeArrival ?? details?.scheduledArrival ?? null, ukDate);

    return <article className={styles.sharedJourney} aria-label="Shared train journey">
        <div className={styles.sharedJourneyHeader}>
            <div>
                <h2>{fromName} &rarr; {toName}</h2>
                {details?.operator && <p>{details.operator}{details.identity ? " · " + details.identity : ""}</p>}
            </div>
            <button type="button" className={styles.refresh} onClick={refresh} disabled={loading}
                aria-label="Refresh journey" title="Refresh journey"><RefreshIcon/></button>
        </div>
        {loading && <p role="status">{result ? "Checking for updates…" : "Finding your train…"}</p>}
        {error && <p role="alert" className={styles.error}>{result ? "Refresh failed. Showing the last available information. " : ""}{error}</p>}
        {details && <div className={styles.sharedArrival}>
            {details.cancelled ? <strong className={styles.cancelled}>Cancelled</strong> : <>
                <p>{details.arrived && live ? "Arrived at" : live ? "Expected arrival at" : scheduled ? "Scheduled arrival at" : "Arrival at"} {toName}</p>
                <strong>{live ?? scheduled ?? "Not available"}</strong>
                {arrivalDate && <p>{arrivalDate}{live && scheduled && !details.arrived && live !== scheduled ? " · Scheduled " + scheduled : ""}</p>}
                {scheduled && !live && <p>No live arrival estimate yet.</p>}
            </>}
            {details.stops.length === 0 && <p>Realtime Trains couldn&apos;t confirm this journey segment.</p>}
        </div>}
        {details && departure && <p>Departure from {fromName}: {format(departure, ukDate)} at {format(departure, ukTime)}</p>}
        {result && <p className={styles.sharedChecked}>Last checked {ukTime.format(result.checked)} · Realtime Trains</p>}
    </article>;
}
