// The names of the design tokens defined in src/index.css, grouped for the
// /design rules page. Values live only in the CSS: the page reads them back
// with getComputedStyle, so it can't show a stale value.

export type Mode = "day" | "night";
export const MODES: Mode[] = ["day", "night"];

export interface TokenGroup {
  title: string;
  note: string;
  /** `on`: the token this one is shown on top of, for translucent or ink tokens. */
  tokens: { name: string; use: string; on?: string }[];
}

export const TOKEN_GROUPS: TokenGroup[] = [
  {
    title: "Surfaces",
    note: "The app sits on a pale sky with panels on top. Public pages use the sky itself.",
    tokens: [
      { name: "--sky", use: "landing and auth background" },
      { name: "--bg", use: "app background" },
      { name: "--surface", use: "panels and rows" },
      { name: "--raised", use: "fields and hover" },
      { name: "--line", use: "hairlines between rows", on: "--surface" },
      { name: "--line-strong", use: "field borders, switch tracks", on: "--surface" },
    ],
  },
  {
    title: "Text",
    note: "--faint is for quiet system details, like when a site was first seen.",
    tokens: [
      { name: "--ink", use: "headings and body" },
      { name: "--soft", use: "secondary text" },
      { name: "--faint", use: "quiet details" },
    ],
  },
  {
    title: "Action",
    note: "One campfire button per screen. Everything else is quieter.",
    tokens: [
      { name: "--accent", use: "the one main action" },
      { name: "--chip", use: "secondary buttons", on: "--sky" },
      { name: "--on-bg", use: "selected segment" },
      { name: "--focus", use: "keyboard focus ring" },
      { name: "--scrim", use: "dims the page behind the tour", on: "--bg" },
    ],
  },
  {
    title: "Status",
    note: "Always next to a word. Color alone never carries the meaning.",
    tokens: [
      { name: "--good", use: "watching, open" },
      { name: "--info", use: "notified, admin" },
      { name: "--warn", use: "failed, delete" },
      { name: "--muted-bg", use: "paused, gone", on: "--surface" },
    ],
  },
  {
    title: "Menu bar",
    note: "A dark rail: forest by day, deep navy at night.",
    tokens: [
      { name: "--rail", use: "menu bar" },
      { name: "--rail-ink", use: "menu icons", on: "--rail" },
      { name: "--rail-on", use: "open item", on: "--rail" },
      { name: "--rail-mark", use: "open item marker", on: "--rail" },
      { name: "--rail-ink-on", use: "open item and logo", on: "--rail" },
      { name: "--avatar", use: "account button" },
    ],
  },
  {
    title: "Scan list",
    note: "A white or dark list beside the menu bar, with the open scan marked.",
    tokens: [
      { name: "--listbg", use: "scan list" },
      { name: "--listitem", use: "open scan" },
    ],
  },
  {
    title: "Campground map",
    note: "Quiet ground so the pins stand out. Pins keep their colors day and night; an open site's pin is --accent.",
    tokens: [
      { name: "--map-land", use: "land" },
      { name: "--map-park", use: "parks and forests" },
      { name: "--map-wood", use: "trees" },
      { name: "--map-water", use: "water" },
      { name: "--map-road", use: "roads" },
      { name: "--map-road-edge", use: "road edges" },
      { name: "--pin", use: "watched campground" },
      { name: "--pin-off", use: "can't be booked online" },
    ],
  },
];
