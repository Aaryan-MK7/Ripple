import { defineConfig } from "vitepress";

// Project Pages base, used only when the repository opts in to docs deployment.
export default defineConfig({
  title: "Ripple",
  description:
    "A local change-impact workbench for services, contracts, and coding agents.",
  base: "/Ripple/",
  cleanUrls: true,
  lastUpdated: true,
  head: [
    ["link", { rel: "icon", href: "/Ripple/ripple.svg", type: "image/svg+xml" }],
  ],
  themeConfig: {
    logo: "/ripple.svg",
    nav: [
      { text: "Guide", link: "/guide/getting-started" },
      { text: "Reference", link: "/reference/cli" },
      { text: "Roadmap", link: "/roadmap" },
      { text: "Impact architecture", link: "/ripple_spec" },
    ],
    sidebar: {
      "/guide/": [
        {
          text: "Guide",
          items: [
            { text: "Getting Started", link: "/guide/getting-started" },
            { text: "Concepts", link: "/guide/concepts" },
            { text: "CLI Agents", link: "/guide/agents" },
            { text: "Memory", link: "/guide/memory" },
            { text: "Terminal UI", link: "/guide/tui" },
            { text: "Claude Code Integration", link: "/guide/claude-code" },
            { text: "Autonomous Workers", link: "/guide/autonomous-workers" },
            { text: "Security", link: "/guide/security" },
          ],
        },
      ],
      "/reference/": [
        {
          text: "Reference",
          items: [
            { text: "CLI", link: "/reference/cli" },
            { text: "MCP Tools", link: "/reference/mcp-tools" },
            { text: "Architecture", link: "/reference/architecture" },
          ],
        },
      ],
    },
    socialLinks: [{ icon: "github", link: "https://github.com/Aaryan-MK7/Ripple" }],
    search: { provider: "local" },
    editLink: {
      pattern: "https://github.com/Aaryan-MK7/Ripple/edit/main/docs/:path",
      text: "Edit this page on GitHub",
    },
    footer: { message: "Development snapshot · FSL-1.1-MIT", copyright: "© 2026 Sumanyu Muku" },
  },
});
