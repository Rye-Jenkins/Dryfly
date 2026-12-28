import { InstanceBase, InstanceStatus } from "@companion-module/base";
import { EMPTY_SHOW, baseUrl, actionDefinitions, feedbackDefinitions, presetDefinitions, variableDefinitions, variableValues } from "./show.js";

const STATUS_EVERY = 500; // ms: buttons follow the show within half a second
const SHOW_EVERY = 3000; // ms: dropdowns and presets follow added or renamed graphics, cues and stingers

/** A connection to Dryfly's remote control (port 4849, keyed) on the graphics Mac. */
class DryflyInstance extends InstanceBase {
  show = EMPTY_SHOW;
  showJson = "";
  status = null;

  async init(config, _isFirstInit, secrets) {
    this.setVariableDefinitions(variableDefinitions);
    await this.configUpdated(config, secrets);
  }

  async configUpdated(config, secrets) {
    this.config = config;
    this.key = secrets?.key ?? "";
    this.stopPolling();
    this.define(EMPTY_SHOW);
    this.shown = null;
    if (!config.host || !this.key) return this.connection(InstanceStatus.BadConfig, "Enter Dryfly's address and key, from Dryfly's Companion window");
    this.connection(InstanceStatus.Connecting);
    const poll = async (load, every) => {
      await load().catch(() => {}); // request() has already said what went wrong
      if (this.polling) this.timers.push(setTimeout(() => poll(load, every), every));
    };
    this.polling = true;
    this.timers = [];
    poll(() => this.loadShow(), SHOW_EVERY);
    poll(() => this.request("GET", "/api/status").then((status) => this.setStatus(status)), STATUS_EVERY);
  }

  async destroy() {
    this.stopPolling();
  }

  stopPolling() {
    this.polling = false;
    for (const timer of this.timers ?? []) clearTimeout(timer);
  }

  getConfigFields() {
    return [
      { type: "static-text", id: "info", width: 12, label: "", value: "In Dryfly, click Companion, turn on Allow remote control, and copy the address and key from Connect." },
      { type: "textinput", id: "host", label: "Dryfly's address", width: 8, default: "", tooltip: "The graphics Mac's name (like graphics.local) or IP address" },
      { type: "number", id: "port", label: "Port", width: 4, default: 4849, min: 1, max: 65535 },
      { type: "secret-text", id: "key", label: "Key", width: 12, default: "", tooltip: "The key after Bearer in Dryfly's Companion window" },
    ];
  }

  /** Sends a request with the key; throws, and shows on the connection, what went wrong. */
  async request(method, path) {
    const base = baseUrl(this.config.host, this.config.port);
    if (!base) {
      this.connection(InstanceStatus.BadConfig, "Dryfly's address should be its IP address, like 192.168.2.61");
      throw new Error("Bad address");
    }
    let response;
    try {
      response = await fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${this.key}` }, signal: AbortSignal.timeout(2000) });
    } catch (error) {
      this.connection(InstanceStatus.ConnectionFailure, `Can't reach Dryfly: ${error.cause?.code ?? error.message}. Is remote control on?`);
      this.setStatus(null);
      throw error;
    }
    const body = await response.json().catch(() => ({}));
    if (response.status === 401) {
      this.connection(InstanceStatus.AuthenticationFailure, "Wrong key: copy it again from Dryfly's Companion window");
      this.setStatus(null);
      throw new Error(body.error);
    }
    if (!response.ok) {
      this.log("warn", body.error ?? `Dryfly answered ${response.status}`);
      throw new Error(body.error);
    }
    this.connection(InstanceStatus.Ok);
    return body;
  }

  /** Shows the connection's state, only when it changes, as it's polled twice a second. */
  connection(state, message = null) {
    if (this.shown === `${state} ${message}`) return;
    this.shown = `${state} ${message}`;
    this.updateStatus(state, message);
  }

  async loadShow() {
    const show = await this.request("GET", "/api/show");
    const json = JSON.stringify(show);
    if (json !== this.showJson) this.define({ ...EMPTY_SHOW, ...show }), (this.showJson = json);
  }

  /** Fills the dropdowns and presets from the show. */
  define(show) {
    this.show = show;
    this.showJson = "";
    this.setActionDefinitions(actionDefinitions(show, (path) => this.request("POST", path).then((status) => this.setStatus(status), (error) => this.log("error", error.message))));
    this.setFeedbackDefinitions(feedbackDefinitions(show, () => this.status));
    this.setPresetDefinitions(...presetDefinitions(show));
  }

  setStatus(status) {
    const changed = JSON.stringify(status) !== JSON.stringify(this.status);
    this.status = status;
    if (!changed) return;
    this.setVariableValues(variableValues(status));
    this.checkAllFeedbacks();
  }
}

export default DryflyInstance;
export const UpgradeScripts = [];
