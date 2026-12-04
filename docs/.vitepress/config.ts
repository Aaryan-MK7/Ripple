import { defineConfig } from "vitepress";

export default defineConfig({
  title: "Ripple",
  description: "Evidence before action. A local workbench for change impact and clear handoffs.",
  base: "/Ripple/",
  cleanUrls: true,
  lastUpdated: true,
  head: [["link", { rel: "icon", href: "/Ripple/ripple.svg", type: "image/svg+xml" }]],
  themeConfig: {
    logo: "/ripple.svg",
    nav: [
      { text: "Workflows", link: "/workflows/first-impact" },
      { text: "Architecture", link: "/architecture/evidence-model" },
      { text: "Reference", link: "/reference/cli" },
      { text: "Direction", link: "/product-direction" },
    ],
    sidebar: {
      "/workflows/": [{ text: "Use Ripple", items: [
        { text: "Your first ripple", link: "/workflows/first-impact" },
        { text: "Connect an agent", link: "/workflows/connect-agents" },
        { text: "Claude session hooks", link: "/workflows/claude-hooks" },
        { text: "Worker sessions", link: "/workflows/worker-sessions" },
        { text: "Session memory", link: "/workflows/session-memory" },
        { text: "Terminal watch", link: "/workflows/terminal-watch" },
        { text: "Local lab", link: "/workflows/local-lab" },
      ] }],
      "/architecture/": [{ text: "Understand Ripple", items: [
        { text: "Evidence model", link: "/architecture/evidence-model" },
        { text: "Change-impact traversal", link: "/architecture/change-impact" },
        { text: "Runtime map", link: "/architecture/runtime-map" },
        { text: "Local trust", link: "/architecture/local-trust" },
      ] }],
      "/reference/": [{ text: "Local interfaces", items: [
        { text: "CLI commands", link: "/reference/cli" },
        { text: "MCP tools", link: "/reference/mcp-tools" },
      ] }],
    },
    socialLinks: [{ icon: "github", link: "https://github.com/Aaryan-MK7/Ripple" }],
    search: { provider: "local" },
    editLink: {
      pattern: "https://github.com/Aaryan-MK7/Ripple/edit/main/docs/:path",
      text: "Improve this Ripple page",
    },
    footer: { message: "Ripple · Development snapshot · FSL-1.1-MIT" },
  },
});
