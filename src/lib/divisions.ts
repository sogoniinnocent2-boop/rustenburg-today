import type { MessageKey } from "./i18n";

export type Division = {
  id: string;
  labelKey: MessageKey;
  slugs: string[];
  links?: Array<{ href: string; labelKey: MessageKey }>;
};

/** The 30 departments stay addressable. These 12 divisions only group navigation. */
export const divisions: Division[] = [
  { id: "news", labelKey: "div.news", slugs: ["news", "podcasts", "tv", "radio", "music"] },
  { id: "events", labelKey: "div.events", slugs: ["events", "competitions"], links: [{ href: "/tickets", labelKey: "nav.tickets" }] },
  { id: "market", labelKey: "div.market", slugs: ["marketplace"] },
  { id: "property", labelKey: "div.property", slugs: ["property"] },
  { id: "business", labelKey: "div.business", slugs: ["business", "advertising", "deals"] },
  { id: "learn", labelKey: "div.learn", slugs: ["learn"] },
  { id: "jobs", labelKey: "div.jobs", slugs: ["jobs"] },
  { id: "community", labelKey: "div.community", slugs: ["community"] },
  { id: "discover", labelKey: "div.discover", slugs: ["map", "tourism", "transport", "services"] },
  { id: "talent", labelKey: "div.talent", slugs: ["talent", "creators"] },
  { id: "life", labelKey: "div.life", slugs: ["food", "sports", "youth", "health", "family", "agriculture", "faith"], links: [{ href: "/safetrack", labelKey: "nav.safetrack" }] },
  { id: "city", labelKey: "div.city", slugs: ["voice", "history", "notices", "support", "technology", "briefing", "ask"] },
];

export function divisionForSlug(slug: string): Division | undefined {
  return divisions.find((division) => division.slugs.includes(slug));
}

/** Grouped links for the primary nav “More” mega-menu (existing routes only). */
export type MegaMenuGroup = {
  id: string;
  labelKey: MessageKey;
  links: Array<{ href: string; labelKey: MessageKey }>;
};

export const megaMenuGroups: MegaMenuGroup[] = [
  {
    id: "discover",
    labelKey: "div.discover",
    links: [
      { href: "/map", labelKey: "dept.map" },
      { href: "/tourism", labelKey: "dept.tourism" },
      { href: "/transport", labelKey: "dept.transport" },
      { href: "/services", labelKey: "dept.services" },
      { href: "/food", labelKey: "dept.food" },
      { href: "/watch", labelKey: "ex.watch" },
      { href: "/history/rustenburg", labelKey: "dept.history" },
      { href: "/sports", labelKey: "dept.sports" },
    ],
  },
  {
    id: "news",
    labelKey: "nav.news",
    links: [
      { href: "/briefing", labelKey: "nav.briefing" },
      { href: "/edition", labelKey: "nav.edition" },
      { href: "/podcasts", labelKey: "dept.podcasts" },
      { href: "/tv", labelKey: "dept.tv" },
      { href: "/radio", labelKey: "dept.radio" },
      { href: "/music", labelKey: "dept.music" },
      { href: "/notices", labelKey: "dept.notices" },
    ],
  },
  {
    id: "business",
    labelKey: "div.business",
    links: [
      { href: "/advertising", labelKey: "dept.advertising" },
      { href: "/deals", labelKey: "dept.deals" },
      { href: "/marketplace", labelKey: "dept.marketplace" },
    ],
  },
  {
    id: "events",
    labelKey: "div.events",
    links: [
      { href: "/events", labelKey: "dept.events" },
      { href: "/calendar", labelKey: "nav.calendar" },
      { href: "/weekend", labelKey: "home.openWeekend" },
      { href: "/competitions", labelKey: "dept.competitions" },
      { href: "/tickets", labelKey: "nav.tickets" },
    ],
  },
  {
    id: "property",
    labelKey: "div.property",
    links: [{ href: "/property", labelKey: "dept.property" }],
  },
  {
    id: "opportunities",
    labelKey: "nav.opportunities",
    links: [
      { href: "/opportunities", labelKey: "home.opportunities" },
      { href: "/jobs", labelKey: "dept.jobs" },
      { href: "/learn", labelKey: "dept.learn" },
      { href: "/talent", labelKey: "dept.talent" },
      { href: "/creators", labelKey: "dept.creators" },
      { href: "/youth", labelKey: "dept.youth" },
    ],
  },
  {
    id: "community",
    labelKey: "div.community",
    links: [
      { href: "/desks", labelKey: "nav.cityDesks" },
      { href: "/community", labelKey: "nav.posts" },
      { href: "/safetrack", labelKey: "nav.safetrack" },
      { href: "/support", labelKey: "dept.support" },
      { href: "/voice", labelKey: "dept.voice" },
      { href: "/faith", labelKey: "dept.faith" },
      { href: "/family", labelKey: "dept.family" },
    ],
  },
  {
    id: "contribute",
    labelKey: "nav.contribute",
    links: [
      { href: "/submit", labelKey: "submit" },
      { href: "/my/submissions", labelKey: "nav.mySubmissions" },
      { href: "/calendar", labelKey: "nav.calendar" },
      { href: "/weekend", labelKey: "home.openWeekend" },
      { href: "/notices", labelKey: "dept.notices" },
    ],
  },
  {
    id: "digital",
    labelKey: "nav.megaDigital",
    links: [
      { href: "/live", labelKey: "nav.live" },
      { href: "/features", labelKey: "nav.features" },
      { href: "/technology", labelKey: "dept.technology" },
      { href: "/productivity", labelKey: "dept.productivity" },
      { href: "/education", labelKey: "nav.education" },
      { href: "/tools", labelKey: "ex.tools" },
      { href: "/books", labelKey: "nav.books" },
      { href: "/ask", labelKey: "nav.ask" },
      { href: "/my", labelKey: "hub.mine" },
      { href: "/cart", labelKey: "nav.cart" },
      { href: "/plans", labelKey: "nav.plans" },
    ],
  },
];
