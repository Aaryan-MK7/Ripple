import { defineConfig } from "vitepress";

const sourceRef = process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || "main";

export default defineConfig({
  title: "Ripple",
  description: "See what a change sets in motion. A local change-impact workbench for services, contracts, and coding agents.",
  base: "/Ripple/",
  cleanUrls: true,
  lastUpdated: true,
  head: [["link", { rel: "icon", href: "/Ripple/ripple.svg", type: "image/svg+xml" }]],
  themeConfig: {
    logo: "/ripple.svg",
    nav: [
      { text: "Why Ripple", link: "/why-ripple" },
      { text: "Get started", link: "/workflows/first-impact" },
      { text: "Handbook", items: [
        { text: "Workbench tour", link: "/workflows/workbench-tour" },
        { text: "Architecture", link: "/architecture/evidence-model" },
        { text: "Interface reference", link: "/reference/cli" },
        { text: "Troubleshooting & FAQ", link: "/troubleshooting" },
        { text: "Status & direction", link: "/product-direction" },
      ] },
    ],
    sidebar: [
      { text: "Start here", items: [
        { text: "Why Ripple", link: "/why-ripple" },
        { text: "Your first impact", link: "/workflows/first-impact" },
        { text: "Workbench tour", link: "/workflows/workbench-tour" },
      ] },
      { text: "Workflows", items: [
        { text: "Follow a contract change", link: "/workflows/contract-change" },
        { text: "Connect an agent", link: "/workflows/connect-agents" },
        { text: "Claude session hooks", link: "/workflows/claude-hooks" },
        { text: "Worker sessions", link: "/workflows/worker-sessions" },
        { text: "Session memory", link: "/workflows/session-memory" },
        { text: "Terminal watch", link: "/workflows/terminal-watch" },
        { text: "Local lab", link: "/workflows/local-lab" },
      ] },
      { text: "Architecture", items: [
        { text: "Evidence model", link: "/architecture/evidence-model" },
        { text: "Change-impact traversal", link: "/architecture/change-impact" },
        { text: "Runtime map", link: "/architecture/runtime-map" },
        { text: "Local trust", link: "/architecture/local-trust" },
      ] },
      { text: "Reference", items: [
        { text: "Service-map schema", link: "/reference/service-map" },
        { text: "Configuration", link: "/reference/configuration" },
        { text: "CLI commands", link: "/reference/cli" },
        { text: "MCP tools", link: "/reference/mcp-tools" },
        { text: "HTTP API", link: "/reference/http-api" },
      ] },
      { text: "Help & direction", items: [
        { text: "Troubleshooting & FAQ", link: "/troubleshooting" },
        { text: "Status & direction", link: "/product-direction" },
      ] },
    ],
    outline: { level: [2, 3] },
    socialLinks: [{ icon: "github", link: "https://github.com/Aaryan-MK7/Ripple" }],
    search: { provider: "local" },
    editLink: {
      pattern: `https://github.com/Aaryan-MK7/Ripple/edit/${sourceRef}/docs/:path`,
      text: "Improve this Ripple page",
    },
    footer: { message: "Ripple · Development snapshot · FSL-1.1-MIT" },
  },
});
