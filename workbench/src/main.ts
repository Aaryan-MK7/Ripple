import { mount } from "svelte";
import App from "./Workbench.svelte";
import "./workbench.css";

mount(App, { target: document.getElementById("app")! });
