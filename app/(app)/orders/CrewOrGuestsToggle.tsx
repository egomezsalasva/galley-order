"use client";

import styles from "./orders.module.css";

type CrewOrGuestsValue = "crew" | "guests";

export function CrewOrGuestsToggle({
  name = "crewOrGuests",
  value,
  onChange,
}: {
  name?: string;
  value: CrewOrGuestsValue;
  onChange: (next: CrewOrGuestsValue) => void;
}) {
  return (
    <div className={styles.crewToggleWrap}>
      <input type="hidden" name={name} value={value} />
      <div
        className={styles.crewToggle}
        role="group"
        aria-label="Crew or guests"
      >
        <button
          type="button"
          className={`${styles.crewToggleButton}${
            value === "crew" ? ` ${styles.crewToggleButtonActive}` : ""
          }`}
          aria-pressed={value === "crew"}
          onClick={() => onChange("crew")}
        >
          Crew
        </button>
        <button
          type="button"
          className={`${styles.crewToggleButton}${
            value === "guests" ? ` ${styles.crewToggleButtonActive}` : ""
          }`}
          aria-pressed={value === "guests"}
          onClick={() => onChange("guests")}
        >
          Guests
        </button>
      </div>
    </div>
  );
}
