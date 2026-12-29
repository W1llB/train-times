import { useId, useRef, useState } from "react";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import stationData from "@/lib/stations.json";
import styles from "./RoutePage.module.css";

interface Station {
    code: string;
    name: string;
}

const stations = stationData.map(([code, name]) => ({ code, name }));
const stationByCode = new Map(stations.map((station) => [station.code, station]));

export function stationName(code: string) {
    return stationByCode.get(code)?.name ?? code;
}
const filterStations = createFilterOptions<Station>({
    stringify: ({ code, name }) => `${name} ${code}`,
    limit: 80,
    trim: true,
});

export default function StationSelect({ label, code, favourites, disabled, onChange, onRemoveFavourite }: {
    label: string;
    code: string;
    favourites: string[];
    disabled: boolean;
    onChange: (code: string) => void;
    onRemoveFavourite: (code: string) => void;
}) {
    const highlighted = useRef<Station | null>(null);
    const [open, setOpen] = useState(false);
    const nameId = useId();
    const favouriteCodes = new Set(favourites);
    const favouriteStations = favourites.flatMap((code) => {
        const station = stationByCode.get(code);
        return station ? [station] : [];
    });
    const selected = stationByCode.get(code) ?? { code, name: code };
    const showName = !open && selected.name !== selected.code;

    return <Autocomplete
        className={styles.station}
        options={[...favouriteStations, ...stations.filter(({ code }) => !favouriteCodes.has(code))]}
        value={selected}
        open={open}
        disabled={disabled}
        disableClearable
        openOnFocus
        selectOnFocus
        size="small"
        groupBy={({ code }) => favouriteCodes.has(code) ? "Favourites" : "Stations"}
        slotProps={{ listbox: { className: styles.stationList }, paper: { className: styles.stationPaper } }}
        renderGroup={({ key, group, children }) => (
            <li key={key}>
                <div className={group === "Favourites"
                    ? `${styles.stationGroupHeading} ${styles.favouritesGroupHeading}`
                    : styles.stationGroupHeading}>{group}</div>
                <ul className={styles.stationGroupOptions}>{children}</ul>
            </li>
        )}
        getOptionKey={({ code }) => code}
        getOptionLabel={({ code }) => code}
        isOptionEqualToValue={(option, value) => option.code === value.code}
        filterOptions={(options, state) => filterStations(options, {
            ...state,
            inputValue: state.inputValue === selected.code ? "" : state.inputValue,
        })}
        onChange={(_, station) => onChange(station.code)}
        onHighlightChange={(_, station) => { highlighted.current = station; }}
        onOpen={() => setOpen(true)}
        onClose={() => {
            setOpen(false);
            highlighted.current = null;
        }}
        onKeyDown={(event) => {
            const station = highlighted.current;
            if (event.altKey && event.key === "Delete" && station && favouriteCodes.has(station.code)) {
                event.preventDefault();
                event.defaultMuiPrevented = true;
                onRemoveFavourite(station.code);
            }
        }}
        renderOption={({ key, ...props }, station) => (
            <li key={key} {...props} className={`${props.className} ${styles.stationOption}`}>
                <span className={styles.stationOptionLabel}><strong>{station.code}</strong><small>{station.name}</small></span>
                {favouriteCodes.has(station.code) && <button type="button" tabIndex={-1}
                        className={styles.dismissFavourite}
                        aria-label={`Remove ${station.name} from favourites`}
                        title="Remove from favourites (Alt+Delete)"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={(event) => {
                            event.stopPropagation();
                            onRemoveFavourite(station.code);
                        }}>&times;</button>}
            </li>
        )}
        renderInput={(params) => <>
            <TextField {...params} label={label}
                className={showName ? styles.stationWithName : undefined}
                slotProps={{
                    htmlInput: {
                        ...params.inputProps,
                        "aria-describedby": showName ? nameId : undefined,
                    },
                }}
            />
            {showName && <span id={nameId} className={styles.selectedStationName} title={selected.name}>{selected.name}</span>}
        </>}
    />;
}
