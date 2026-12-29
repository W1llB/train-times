"use client";

import { useEffect, useSyncExternalStore } from "react";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import styles from "./RoutePage.module.css";

const themeKey = "trackside.theme.v1";
const themeChange = "trackside:theme";
let temporaryTheme: "light" | "dark" | null = null;

function savedTheme() {
    if (temporaryTheme) return temporaryTheme;
    try {
        const value = window.localStorage.getItem(themeKey);
        return value === "light" || value === "dark" ? value : null;
    } catch {
        return null;
    }
}

function subscribe(notify: () => void) {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", notify);
    window.addEventListener("storage", notify);
    window.addEventListener(themeChange, notify);
    return () => {
        media.removeEventListener("change", notify);
        window.removeEventListener("storage", notify);
        window.removeEventListener(themeChange, notify);
    };
}

function readTheme() {
    return savedTheme() ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}

export default function ThemeToggle() {
    const theme = useSyncExternalStore(subscribe, readTheme, () => null);
    const isDark = theme === "dark";
    const label = isDark ? "Switch to light mode" : "Switch to dark mode";

    useEffect(() => {
        if (theme) document.documentElement.dataset.theme = theme;
    }, [theme]);

    function toggleTheme() {
        const next = isDark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
            window.localStorage.setItem(themeKey, next);
            temporaryTheme = null;
        } catch {
            temporaryTheme = next;
        }
        window.dispatchEvent(new Event(themeChange));
    }

    return <button type="button" className={styles.iconToggle} disabled={theme === null}
        aria-label={label} title={label} onClick={toggleTheme}>
        {isDark ? <LightModeOutlinedIcon fontSize="small"/> : <DarkModeOutlinedIcon fontSize="small"/>}
    </button>;
}
