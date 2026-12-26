"use client";
import { useState } from "react";
import { freshness } from "../../lib/freshness";
export function Freshness() {
  const [hours, change] = useState(48);
  const weight = freshness(hours);
  return (
    <div className="timeDemo">
      <label htmlFor="age">
        Post age <strong>{hours} hours</strong>
      </label>
      <input
        type="range"
        id="age"
        min={0}
        max={168}
        step={6}
        value={hours}
        onChange={(e) => change(+e.target.value)}
        aria-valuetext={hours + " hours"}
      />
      <div aria-hidden="true">
        <i style={{ width: weight * 100 + "%" }} />
      </div>
      <output htmlFor="age">
        {(weight * 100).toFixed(1)}% of the original freshness
      </output>
    </div>
  );
}
