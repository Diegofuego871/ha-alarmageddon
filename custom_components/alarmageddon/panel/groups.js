// Empfängergruppen (1.100.0, Wunsch des Nutzers 2026-11-29, Mockup docs/mockups/benachrichtigungsgruppen-v1): mehrere Benachrichtigungsdienste (zum Beispiel die
// Handys einer Familie) unter einem Namen. Eine Gruppe ist ein eigener Dienst notify.<name> (Server: recipient_groups.py) und lässt sich bei den
// Standard-Empfängern wie jeder andere Dienst wählen. Gruppen, die Home Assistant selbst mitbringt, stehen nur lesbar mit in der Liste.
//
// Aufbau wie die Codes pro Person: ein Kapitel ganz oben unter Konfiguration › Meldungen (Zusammenfassung, "Gruppe hinzufügen", "Gruppen anzeigen"),
// ein Fenster mit Suche, Filterpillen und Tabelle, ein zweites für Hinzufügen und Bearbeiten. Der Einrichtungsassistent (Schritt "Meldungen") hat nur
// eine Zeile mit einem Knopf, der dasselbe Fenster öffnet: es gibt keine zweite Ansicht, die mitgepflegt werden muss.
//
// Gespeichert wird sofort auf dem Server (anders als die Meldungen der Seite hat eine Gruppe keinen Entwurf mit "Speichern" der Seite: sie ist ein
// eigener Dienst, den Automationen nutzen). Ein Knopf, der etwas an den Server schickt, nimmt bis zur Antwort keinen zweiten Druck an.
// Mit dem Cache-Buster der Seite laden wie alle Module (LEARNINGS): ein gewöhnlicher `import ... from "./common.js"` holte eine zweite, unversionierte
// Kopie, die die App bis zu 31 Tage zwischenspeichert; war sie älter, fehlten Symbole (leere Stelle statt Home-Assistant-Logo, Meldung des Nutzers 2026-11-29)
const V = new URL(import.meta.url).search;
const { chapter, dangerTitle, errText, esc, iconTitle, ic, matchQuery, searchField } = await import(`./common.js${V}`);

const TINT = "ag-tint ag-tint-groups on";
const SERVER_ERRORS = ["name_taken", "name_required", "too_many", "invalid_member", "group_member", "unknown_member", "not_found"];
export const short = (service) => String(service || "").replace(/^notify\./, "");

export class GroupsUi {
  constructor(host) {
    this.host = host;
    this.q = "";
    this.filter = "all";
    this.sort = { key: "name", dir: "asc" };
    this.edit = null; // Formular: { id, name, members, current, service, error }
    this._sending = new Set();
    this._seq = 0;
  }

  _t(key, vars) {
    return this.host._t(key, vars);
  }

  get data() {
    const d = this.host._data?.recipient_groups;
    return { own: d?.own || [], ha: d?.ha || [], max: d?.max || 20, name_max: d?.name_max || 40, max_members: d?.max_members || 20 };
  }

  // Alle Zeilen der Liste: erst die eigenen, dann die von Home Assistant (nur lesbar)
  rows() {
    const d = this.data;
    return [
      ...d.own.map((g) => ({ ...g, ha: false })),
      ...d.ha.map((g) => ({ ...g, id: "", ha: true, registered: true })),
    ];
  }

  _dlg() {
    return this.host._root.getElementById("ag-grouplist");
  }

  _formDlg() {
    return this.host._root.getElementById("ag-group");
  }

  // ----- Kapitel und Zeile -----

  // Zusammenfassung: "3 Gruppen" und, wenn es welche gibt, "und 2 weitere von Home Assistant"
  _summary() {
    const d = this.data;
    const n = d.own.length;
    const title = n === 0 ? this._t("groupsNone") : n === 1 ? this._t("groupsOne") : this._t("groupsMany", { n });
    return { title, sub: d.ha.length ? this._t(n ? "groupsHaMore" : "groupsHaOnly", { n: d.ha.length }) : "" };
  }

  _sumRow(extraClass = "") {
    const { title, sub } = this._summary();
    const full = this.data.own.length >= this.data.max;
    return `<div class="ag-setrow ag-rtsum ${extraClass}"><span class="ag-oav ${TINT}" aria-hidden="true">${ic("peopleGroup", 20)}</span>
      <div class="ag-settx"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>
      <div class="ag-btnrow"><button class="ag-btn" data-grp="add" ${full ? "disabled" : ""}>${ic("plus", 18)}${esc(this._t("groupAdd"))}</button>
        <button class="ag-btn" data-grp="open">${ic("peopleGroup", 18)}${esc(this._t("groupsShow"))}</button></div></div>`;
  }

  // Kapitel ganz oben unter Konfiguration › Meldungen
  chapterHtml() {
    return chapter(this._t("groupsTitle"), `<div class="ag-card ag-setlist ag-codes ag-rt ag-groups">${this._sumRow()}</div>`, this._t("groupsHint"), "ag-grpchap");
  }

  // Einrichtungsassistent, Schritt "Meldungen": nur die Zeile mit Zusammenfassung und einem Knopf, der dasselbe Fenster öffnet
  wizardRowHtml() {
    const { title, sub } = this._summary();
    return `<div class="ag-card ag-setlist ag-wz-groups"><div class="ag-setrow ag-rtsum"><span class="ag-oav ${TINT}" aria-hidden="true">${ic("peopleGroup", 20)}</span>
      <div class="ag-settx"><b>${esc(this._t("groupsTitle"))}</b><small>${esc([title, sub].filter(Boolean).join(" · "))}</small></div>
      <div class="ag-btnrow"><button class="ag-btn" data-grp="open">${ic("peopleGroup", 18)}${esc(this._t("groupsManage"))}</button></div></div></div>`;
  }

  // ----- Fenster mit der Liste -----

  _pills(members) {
    const services = new Set(this.host._data?.notify_services || []);
    return `<div class="ag-grp-mem">${members.length
      ? members.map((m) => `<span class="ag-rpill ${services.has(m) ? "" : "gone"}">${ic("bell", 14)}<span>${esc(short(m))}</span></span>`).join("")
      : `<span class="ag-t2 ag-small">${esc(this._t("groupNoMembersShort"))}</span>`}</div>`;
  }

  _table() {
    const t = (k, v) => this._t(k, v);
    const all = this.rows();
    const shown = all.filter((g) => (this.filter === "own" ? !g.ha : this.filter === "ha" ? g.ha : true) && matchQuery(this.q, g.name, g.service, ...g.members.map(short)));
    if (!shown.length) return `<div class="ag-card ag-popempty"><span class="ag-t2">${esc(t("groupNoMatch"))}</span></div>`;
    const cmp = (a, b) => String(a).localeCompare(String(b), this.host._lang || "en", { sensitivity: "base", numeric: true });
    const list = [...shown].sort((a, b) => {
      const by = this.sort.key === "members" ? a.members.length - b.members.length : cmp(a.name, b.name);
      return (by || cmp(a.name, b.name)) * (this.sort.dir === "desc" ? -1 : 1);
    });
    const btn = (act, icon, label, id) => `<button class="ag-iconbtn" data-grp="${act}" data-id="${esc(id)}" title="${esc(label)}" aria-label="${esc(label)}">${ic(icon, 18)}</button>`;
    const rows = list.map((g) => {
      const badge = g.ha
        ? `<span class="ag-grp-badge" title="${esc(t("groupHaTip"))}">${ic("homeAssistant", 13)}${esc(t("groupHaBadge"))}</span><span class="ag-grp-lock-ic" title="${esc(t("groupHaTip"))}">${ic("lockClosed", 13)}</span>`
        : g.registered === false
          ? `<span class="ag-grp-badge warn" title="${esc(t("groupInactiveTip"))}">${ic("alert", 13)}${esc(t("groupInactive"))}</span>`
          : "";
      const acts = g.ha ? "" : `<div class="ag-wf-btns ag-codebtns">${btn("edit", "pencil", `${t("groupEdit")}: ${g.name}`, g.id)}${btn("del", "trash", `${t("remove")}: ${g.name}`, g.id)}</div>`;
      return `<tr data-group="${esc(g.id || `ha:${g.name}`)}" class="${g.ha ? "ag-grp-ha" : ""}"><td class="ag-codename ag-grp-name"><b>${esc(g.name)}</b>${badge}<div class="ag-grp-svc">${esc(g.service)}</div>
        <div class="ag-grp-under">${this._pills(g.members)}</div></td><td class="ag-grp-memcol">${this._pills(g.members)}</td><td class="ag-acts">${acts}</td></tr>`;
    }).join("");
    const th = (k, label) => {
      const on = this.sort.key === k;
      return `<th class="ag-grp-th-${k}" aria-sort="${on ? (this.sort.dir === "desc" ? "descending" : "ascending") : "none"}"><button type="button" class="ag-sortbtn ${on ? "on" : ""}" data-grp="sort" data-key="${k}" title="${esc(t("sortBy", { column: label }))}">${esc(label)}${on ? ic(this.sort.dir === "desc" ? "arrowDown" : "arrowUp", 14) : ""}</button></th>`;
    };
    return `<div class="ag-card ag-codewrap"><table class="ag-table ag-codetable ag-grptable"><tr>${th("name", t("groupColName"))}${th("members", t("groupColMembers"))}<th class="ag-codeacts"></th></tr>${rows}</table></div>`;
  }

  _chips() {
    const rows = this.rows();
    const n = { all: rows.length, own: rows.filter((g) => !g.ha).length, ha: rows.filter((g) => g.ha).length };
    const chip = (k, icon, label) => `<button type="button" class="ag-chip ${this.filter === k ? "on" : ""}" data-grp="filter" data-filter="${k}" aria-pressed="${this.filter === k}">${icon ? ic(icon, 16) : ""}${esc(label)} ${n[k]}</button>`;
    return chip("all", "", this._t("groupFilterAll")) + chip("own", "shield", this._t("groupFilterOwn")) + (n.ha ? chip("ha", "homeAssistant", this._t("groupFilterHa")) : "");
  }

  listHtml() {
    const t = (k, v) => this._t(k, v);
    const rows = this.rows();
    const add = (cls) => `<button class="ag-btn ${cls}" data-grp="add" ${this.data.own.length >= this.data.max ? "disabled" : ""}>${ic("plus", 18)}${esc(t("groupAdd"))}</button>`;
    const tools = rows.length ? `<div class="ag-tools ag-pop-tools">${searchField("data-grp", "search", this.q, t("groupFilter"), t("clearSearch"))}${this._chips()}</div>` : "";
    const body = rows.length ? `<div class="ag-grpbody">${this._table()}</div>` : `<div class="ag-card ag-rtempty"><span class="ag-t2">${esc(t("groupsEmpty"))}</span>${add("primary")}</div>`;
    // Hinweis (1.101.0, Wunsch des Nutzers 2026-11-29): nur wenn es Gruppen von Home Assistant gibt, unter der Liste
    const tip = this.data.ha.length ? `<p class="ag-t2 ag-small ag-grp-tip">${ic("info", 14)} <span>${esc(t("groupsTip"))}</span></p>` : "";
    return `<div class="ag-dlg-body ag-code-pop"><div class="ag-pop-head">${iconTitle("peopleGroup", TINT, t("groupsTitle"))}${tools}</div>${body}${rows.length ? tip : ""}
      <div class="ag-dlg-btns"><button class="ag-btn" data-grp="list-close">${esc(t("close"))}</button>${rows.length ? add("primary") : ""}</div></div>`;
  }

  open() {
    const dlg = this._dlg();
    if (!dlg.open) Object.assign(this, { q: "", filter: "all" });
    this.refresh(true);
    if (!dlg.open) dlg.showModal();
  }

  // Nach jeder Änderung folgt das offene Fenster. Steht die Tabelle schon da, wird nur sie neu gezeichnet: das Suchfeld behält Text und Fokus.
  refresh(force = false) {
    const dlg = this._dlg();
    if (!dlg || (!dlg.open && !force)) return;
    const body = dlg.querySelector(".ag-grpbody");
    if (!force && body && this.rows().length) {
      body.innerHTML = this._table();
      const chips = dlg.querySelector(".ag-pop-tools");
      if (chips) {
        chips.querySelectorAll(".ag-chip").forEach((c) => c.remove());
        chips.insertAdjacentHTML("beforeend", this._chips());
      }
      const add = dlg.querySelector('[data-grp="add"]');
      if (add) add.disabled = this.data.own.length >= this.data.max;
      return;
    }
    const top = dlg.querySelector(".ag-dlg-body")?.scrollTop || 0;
    dlg.innerHTML = this.listHtml();
    const again = dlg.querySelector(".ag-dlg-body");
    if (again && top) again.scrollTop = top;
  }

  // Nach einer Änderung auf dem Server: Daten neu holen, offenes Fenster und die Seite (Kapitel, Empfänger) nachziehen
  async _changed() {
    await this.host._fetch();
    this.refresh();
    this.host._renderView(true);
  }

  // ----- Formular: Hinzufügen und Bearbeiten -----

  _services() {
    const own = new Set(this.data.own.map((g) => g.service));
    return (this.host._data?.notify_services || []).filter((s) => !own.has(s));
  }

  // Eine Gruppe von Home Assistant trägt in der Auswahl ihre Mitgliederzahl: sie wird beim Hinzufügen aufgelöst
  _optionLabel(service) {
    const g = this.data.ha.find((x) => x.service === service);
    return g ? this._t("groupOptHa", { name: short(service), count: g.members.length }) : short(service);
  }

  _membersHtml() {
    const e = this.edit;
    const services = this._services();
    const free = services.filter((s) => !e.members.includes(s));
    const pills = e.members.map((m) => `<span class="ag-rpill ${services.includes(m) ? "" : "gone"}">${ic("bell", 14)}<span>${esc(short(m))}</span><button type="button" class="ag-rx" data-grp="member-del" data-member="${esc(m)}" aria-label="${esc(this._t("ntRemove", { name: short(m) }))}">${ic("close", 14)}</button></span>`).join("");
    const select = services.length
      ? `<select class="ag-input ag-rsel" data-grp="member-add" aria-label="${esc(this._t("groupAddMember"))}" ${free.length && e.members.length < this.data.max_members ? "" : "disabled"}>
          <option value="">${esc(this._t(free.length ? "groupAddMember" : "groupAllChosen"))}</option>${free.map((s) => `<option value="${esc(s)}">${esc(this._optionLabel(s))}</option>`).join("")}</select>`
      : `<div class="ag-t2 ag-small">${esc(this._t("ntNoServices"))}</div>`;
    const none = !e.members.length && services.length ? `<small class="ag-warntext">${ic("alert", 14)} ${esc(this._t("groupNoMembers"))}</small>` : "";
    return `${select}${pills ? `<div class="ag-rpills">${pills}</div>` : ""}${none}${this._noteHtml()}`;
  }

  _previewHtml() {
    const e = this.edit;
    if (e.id) return "";
    if (e.error === "name_taken") return `<span class="ag-warntext">${ic("alert", 14)} ${esc(this._t("groupServiceTaken", { service: e.service }))}</span>`;
    if (e.service && !e.error) return `<span class="ag-grp-ok">${ic("check", 14)} ${esc(this._t("groupServiceAs", { service: e.service }))}</span>`;
    return "";
  }

  _canSave() {
    const e = this.edit;
    return Boolean(e) && (e.id ? true : Boolean(e.name.trim()) && Boolean(e.service) && !e.error);
  }

  openForm(id = "") {
    const g = id ? this.data.own.find((x) => x.id === id) : null;
    if (id && !g) return;
    this.edit = { id, name: g?.name || "", members: [...(g?.members || [])], current: new Set(g?.members || []), service: g?.service || "", error: "" };
    const t = (k, v) => this._t(k, v);
    const name = g
      ? `<input class="ag-input" data-grp="name" data-key="name" value="${esc(g.name)}" disabled aria-label="${esc(t("groupName"))}"><small class="ag-chap-h ag-grp-lock">${esc(t("groupNameLocked", { service: g.service }))}</small>`
      : `<input class="ag-input" data-grp="name" data-key="name" maxlength="${this.data.name_max}" autocomplete="off" aria-label="${esc(t("groupName"))}"><div class="ag-grp-pre" aria-live="polite"></div>`;
    const dlg = this._formDlg();
    dlg.classList.remove("ag-wide");
    dlg.innerHTML = `<div class="ag-dlg-body ag-codeform">${iconTitle("peopleGroup", TINT, t(g ? "groupEdit" : "groupAdd"))}
      ${chapter(t("groupName"), name)}
      ${chapter(t("groupMembers"), `<div class="ag-grp-members">${this._membersHtml()}</div>`, t("groupMembersHint"))}
      <div class="ag-dlg-err" aria-live="polite"></div>
      <div class="ag-dlg-btns"><button type="button" class="ag-btn" data-grp="form-close">${esc(t("cancel"))}</button><button class="ag-btn primary" data-grp="save" ${this._canSave() ? "" : "disabled"}>${ic("check", 18)}${esc(t("save"))}</button></div></div>`;
    dlg.showModal();
    this.host.systemUi._focusName(dlg, "name");
  }

  _formError(text) {
    const box = this._formDlg().querySelector(".ag-dlg-err");
    if (box) box.textContent = text;
  }

  _redrawMembers() {
    const box = this._formDlg().querySelector(".ag-grp-members");
    if (box) box.innerHTML = this._membersHtml();
  }

  // Vorschau des Dienstnamens beim Tippen (der Server rechnet, wie er den Namen zum Dienst macht und ob es ihn schon gibt)
  _preview(value) {
    const e = this.edit;
    const dlg = this._formDlg();
    e.name = value;
    e.service = "";
    e.error = "";
    const seq = (this._seq += 1);
    clearTimeout(this._timer);
    const draw = () => {
      const pre = dlg.querySelector(".ag-grp-pre");
      if (pre) pre.innerHTML = this._previewHtml();
      const save = dlg.querySelector('[data-grp="save"]');
      if (save) save.disabled = !this._canSave();
    };
    this._formError("");
    draw();
    if (!value.trim()) return;
    this._timer = setTimeout(async () => {
      let res = null;
      try {
        res = await this.host._hass.callWS({ type: "alarmageddon/preview_group", name: value });
      } catch {
        res = null;
      }
      if (seq !== this._seq || !dlg.open || !this.edit) return;
      e.service = res?.service || "";
      e.error = res?.error || (res ? "" : "name_required");
      draw();
    }, 200);
  }

  async _sendOnce(key, button, work) {
    if (this._sending.has(key)) return;
    this._sending.add(key);
    if (button) button.disabled = true;
    try {
      await work();
    } finally {
      this._sending.delete(key);
      if (button?.isConnected) button.disabled = false;
    }
  }

  _errText(err) {
    return SERVER_ERRORS.includes(err?.code) ? this._t(`groupErr_${err.code}`) : this._t("errGeneric", { message: errText(err) });
  }

  async save() {
    const e = this.edit;
    if (!e || !this._canSave()) return;
    const dlg = this._formDlg();
    await this._sendOnce("save", dlg.querySelector('[data-grp="save"]'), async () => {
      try {
        const msg = e.id
          ? { type: "alarmageddon/update_group", group_id: e.id, members: e.members }
          : { type: "alarmageddon/add_group", name: e.name.trim(), members: e.members };
        await this.host._hass.callWS(msg);
      } catch (err) {
        this._formError(this._errText(err));
        return;
      }
      dlg.close();
      this.edit = null;
      await this._changed();
    });
  }

  // ----- Entfernen -----

  // Steht der Dienst der Gruppe noch bei den Empfängern (Alarme, Wartung, einzelne Meldungen), sagt die Rückfrage es dazu
  _isRecipient(service) {
    try {
      return JSON.stringify(this.host._data?.notify || {}).includes(`"${service}"`);
    } catch {
      return false;
    }
  }

  openRemove(id) {
    const g = this.data.own.find((x) => x.id === id);
    if (!g) return;
    const dlg = this._formDlg();
    dlg.classList.remove("ag-wide");
    dlg.innerHTML = `<div class="ag-dlg-body">${dangerTitle("trash", this._t("groupRemoveTitle"))}<div class="ag-t2">${esc(this._t("groupRemoveText", { name: g.name, service: g.service }))}</div>
      ${this._isRecipient(g.service) ? `<small class="ag-warntext">${ic("alert", 14)} ${esc(this._t("groupRemoveUsed"))}</small>` : ""}
      <div class="ag-dlg-err" aria-live="polite"></div>
      <div class="ag-dlg-btns"><button class="ag-btn" data-grp="form-close">${esc(this._t("cancel"))}</button><button class="ag-btn danger" data-grp="remove-go" data-id="${esc(id)}">${ic("trash", 18)}${esc(this._t("remove"))}</button></div></div>`;
    dlg.showModal();
  }

  async remove(id) {
    const dlg = this._formDlg();
    await this._sendOnce("remove", dlg.querySelector('[data-grp="remove-go"]'), async () => {
      try {
        await this.host._hass.callWS({ type: "alarmageddon/remove_group", group_id: id });
      } catch (err) {
        this._formError(this._errText(err));
        return;
      }
      dlg.close();
      await this._changed();
    });
  }

  // ----- Ereignisse -----

  onClick(el) {
    const act = el.dataset.grp;
    if (act === "search") return true; // ein Klick ins Suchfeld löst nichts aus
    if (act === "search-clear") {
      const input = el.closest(".list-search").querySelector("input");
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
      return true;
    }
    if (act === "open") this.open();
    else if (act === "add") this.openForm();
    else if (act === "edit") this.openForm(el.dataset.id);
    else if (act === "del") this.openRemove(el.dataset.id);
    else if (act === "list-close") this._dlg().close();
    else if (act === "form-close") {
      this.edit = null;
      this._formDlg().close();
    } else if (act === "save") this.save();
    else if (act === "remove-go") this.remove(el.dataset.id);
    else if (act === "filter") {
      this.filter = el.dataset.filter;
      this.refresh();
    } else if (act === "sort") {
      this.sort = { key: el.dataset.key, dir: this.sort.key === el.dataset.key && this.sort.dir === "asc" ? "desc" : "asc" };
      this.refresh();
    } else if (act === "member-del") {
      this.edit.members = this.edit.members.filter((m) => m !== el.dataset.member);
      this._redrawMembers();
    } else return false;
    return true;
  }

  onInput(el) {
    if (el.dataset.grp === "search") {
      this.q = el.value;
      el.closest(".list-search")?.querySelector(".ag-clear")?.toggleAttribute("hidden", !el.value); // der X-Knopf erscheint mit der Eingabe (Grundregel)
      this.refresh();
      return true;
    }
    if (el.dataset.grp === "name" && this.edit && !this.edit.id) {
      this._preview(el.value);
      return true;
    }
    return false;
  }

  onChange(el) {
    if (el.dataset.grp !== "member-add") return false;
    if (el.value && this.edit) {
      this._addMember(el.value);
      this._formError("");
    }
    this._redrawMembers();
    return true;
  }

  // Eine Gruppe von Home Assistant wird nicht als Mitglied angelegt, sondern in ihre Dienste aufgelöst (Entscheid des Nutzers 2026-11-29, "Ok b"): die
  // Mitglieder stehen einzeln da (Stand von jetzt), jedes lässt sich einzeln prüfen und entfernen. Verschachtelte Gruppen werden mit einer Menge
  // schon besuchter Dienste aufgelöst, eine Schleife endet. Nur was es als Dienst gibt und keine Gruppe von Alarmageddon ist, wird übernommen.
  _addMember(service) {
    const e = this.edit;
    const ha = new Map(this.data.ha.map((g) => [g.service, g]));
    if (!ha.has(service)) {
      if (!e.members.includes(service)) e.members.push(service);
      e.note = null;
      return;
    }
    const usable = new Set(this._services());
    const seen = new Set([service]);
    const found = [];
    const walk = (svc) => {
      for (const m of ha.get(svc).members) {
        if (seen.has(m)) continue;
        seen.add(m);
        if (ha.has(m)) walk(m);
        else if (usable.has(m)) found.push(m);
      }
    };
    walk(service);
    const fresh = found.filter((m) => !e.members.includes(m));
    const room = Math.max(0, this.data.max_members - e.members.length);
    const added = fresh.slice(0, room);
    e.members.push(...added);
    e.note = { name: short(service), added: added.length, present: found.length - fresh.length, cut: fresh.length - added.length, max: this.data.max_members };
  }

  _noteHtml() {
    const n = this.edit?.note;
    if (!n) return "";
    const t = (k, v) => this._t(k, v);
    const text = n.added ? t("groupExpanded", { name: n.name, count: n.added }) : t("groupExpandedNone", { name: n.name });
    const more = (n.present ? ` ${t("groupExpandedPresent", { count: n.present })}` : "") + (n.cut ? ` ${t("groupExpandedCut", { count: n.cut, max: n.max })}` : "");
    return `<small class="ag-warntext ag-grp-note">${ic("alert", 14)} ${esc(text + more)}</small>`;
  }
}
