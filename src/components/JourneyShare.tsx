import { useState } from "react";
import styles from "./RoutePage.module.css";

export default function JourneyShare({ url, title }: { url: string; title: string }) {
    const [feedback, setFeedback] = useState("");
    const [sharing, setSharing] = useState(false);

    async function share() {
        setFeedback("");
        setSharing(true);
        try {
            if (navigator.share) {
                try {
                    await navigator.share({ title, url });
                    return;
                } catch (error) {
                    if (error instanceof DOMException && error.name === "AbortError") return;
                }
            }
            await navigator.clipboard.writeText(url);
            setFeedback("Journey link copied.");
        } catch {
            setFeedback("Automatic copy isn’t available. Select and copy the link.");
        } finally {
            setSharing(false);
        }
    }

    return <div className={styles.journeyShare}>
        <label>Journey link
            <input readOnly value={url} onFocus={(event) => event.target.select()}/>
        </label>
        <button type="button" onClick={() => void share()} disabled={sharing}>Share or copy link</button>
        {feedback && <p role="status">{feedback}</p>}
    </div>;
}
