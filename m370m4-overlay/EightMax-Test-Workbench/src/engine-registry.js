/* EightMax Test Workbench 0.37.0 Milestone 4: the register of engine installations the user has inspected.
 *
 * Several versions can be registered at once (for example EightMax 5.24 and 5.25 side by side). One can be selected for OFFLINE STUDY
 * INSPECTION: the Engine Management panel then reads strategy data against that engine's profile. Registering or selecting an engine never
 * enables decisions, never starts the engine and never connects it to gameplay, capture or input:
 *   - the registry document always carries executionEnabled: false; a stored document claiming otherwise is repaired on load and reported;
 *   - entries hold the inspection summary (identity, verdict, problems) - never a path that anything executes;
 *   - an inspection that was rejected (unknown version, build mismatch, conflicting identity, modified programs) cannot be registered.
 * The Workbench starts and works with an empty registry (the default).
 *
 * Storage is injected ({ getItem, setItem, removeItem }, e.g. window.localStorage); the module itself is pure.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchEngineRegistry = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA = 'eightmax-engine-registry', SCHEMA_VERSION = 1, STORAGE_KEY = 'eightmax.workbench.engineRegistry.v1';
  class RegistryError extends Error { constructor(code, message) { super(message); this.name = 'RegistryError'; this.code = code; } }
  const empty = () => ({ schema: SCHEMA, schemaVersion: SCHEMA_VERSION, executionEnabled: false, selectedForStudy: null, installations: [], importedProfiles: [] });

  class EngineRegistry {
    constructor(storage, options = {}) { this.storage = storage || null; this.now = options.now || (() => new Date().toISOString()); this.notices = []; this.doc = this.load(); if (this.notices.some((n) => n.code === 'execution-flag-repaired')) { try { this.save(); } catch (e) { /* storage refused: the in-memory register is still repaired */ } } }

    load() {
      if (!this.storage) return empty();
      let raw; try { raw = this.storage.getItem(STORAGE_KEY); } catch (e) { this.notices.push({ code: 'storage-unavailable', message: 'The engine register could not be read: ' + e.message }); return empty(); }
      if (!raw) return empty();
      let d; try { d = JSON.parse(raw); } catch (e) { this.notices.push({ code: 'registry-corrupted', message: 'The stored engine register was not valid JSON and was reset' }); return empty(); }
      if (!d || d.schema !== SCHEMA || d.schemaVersion !== SCHEMA_VERSION || !Array.isArray(d.installations)) { this.notices.push({ code: 'registry-unsupported', message: 'The stored engine register has an unknown format and was reset' }); return empty(); }
      if (d.executionEnabled !== false) { this.notices.push({ code: 'execution-flag-repaired', message: 'The stored engine register claimed decision execution was enabled; it is always disabled in this release and was repaired' }); d.executionEnabled = false; }
      for (const i of d.installations) if (i.executionEnabled !== false) { i.executionEnabled = false; this.notices.push({ code: 'execution-flag-repaired', message: 'Installation ' + i.id + ' carried an execution flag; repaired' }); }
      if (!Array.isArray(d.importedProfiles)) d.importedProfiles = [];
      if (d.selectedForStudy && !d.installations.some((i) => i.id === d.selectedForStudy)) d.selectedForStudy = null;
      return d;
    }
    save() { if (this.storage) this.storage.setItem(STORAGE_KEY, JSON.stringify(this.doc)); }

    /** Register an inspected installation (engine-inspector.js report). Returns the entry. */
    register(inspection, options = {}) {
      if (!inspection || inspection.schema !== 'eightmax-engine-inspection') throw new RegistryError('not-an-inspection', 'Only an engine inspection report can be registered');
      if (inspection.verdict === 'rejected' || !inspection.identity || inspection.identity.status !== 'verified') throw new RegistryError('engine-not-verified', 'This engine was not verified and cannot be registered: ' + inspection.summary);
      const id = inspection.identity, key = id.profileId + '@' + id.build + '@' + (options.label || inspection.folderName || '');
      if (this.doc.installations.some((i) => i.key === key)) throw new RegistryError('already-registered', 'This installation is already registered');
      const entry = {
        id: 'eng-' + (this.doc.installations.reduce((n, i) => Math.max(n, Number(String(i.id).slice(4)) || 0), 0) + 1), key,
        label: options.label || (inspection.folderName ? inspection.folderName + ' (' + id.version + ')' : 'EightMax ' + id.version),
        profileId: id.profileId, version: id.version, build: id.build, layout: inspection.layout, folderName: inspection.folderName,
        verdict: inspection.verdict, problems: inspection.problems.map((p) => p.code + ': ' + p.message), warnings: inspection.warnings.map((w) => w.code + ': ' + w.message),
        programs: (inspection.programs || []).map((p) => ({ name: p.name, sha256: p.sha256, bytes: p.bytes })),
        strategyDatabases: (inspection.strategyDatabases || []).length, registeredAt: this.now(), executionEnabled: false,
      };
      this.doc.installations.push(entry); this.save(); return entry;
    }
    remove(id) { const n = this.doc.installations.length; this.doc.installations = this.doc.installations.filter((i) => i.id !== id); if (this.doc.selectedForStudy === id) this.doc.selectedForStudy = null; const removed = this.doc.installations.length !== n; if (removed) this.save(); return removed; }
    list() { return this.doc.installations.map((i) => ({ ...i, selected: this.doc.selectedForStudy === i.id })); }
    get(id) { return this.doc.installations.find((i) => i.id === id) || null; }

    /** Select an installation for offline study inspection. Never enables execution. */
    selectForStudy(id) {
      if (id === null) { this.doc.selectedForStudy = null; this.save(); return { ok: true, selected: null, executionEnabled: false }; }
      const e = this.get(id); if (!e) throw new RegistryError('unknown-installation', 'No registered installation ' + id);
      this.doc.selectedForStudy = id; this.save();
      return { ok: true, selected: e.id, profileId: e.profileId, purpose: 'offline-study-inspection', executionEnabled: false };
    }
    selected() { return this.doc.selectedForStudy ? this.get(this.doc.selectedForStudy) : null; }

    /** Engine profiles imported by the user (validated by engine-compat.js before they are stored). */
    storeImportedProfile(profileDoc) { if (this.doc.importedProfiles.some((p) => p.profileId === profileDoc.profileId)) throw new RegistryError('duplicate-profile', 'Profile ' + profileDoc.profileId + ' is already imported'); this.doc.importedProfiles.push(profileDoc); this.save(); }
    removeImportedProfile(profileId) { const n = this.doc.importedProfiles.length; this.doc.importedProfiles = this.doc.importedProfiles.filter((p) => p.profileId !== profileId); const inUse = this.doc.installations.filter((i) => i.profileId === profileId); for (const i of inUse) this.remove(i.id); if (n !== this.doc.importedProfiles.length) this.save(); return { removed: n !== this.doc.importedProfiles.length, installationsRemoved: inUse.length }; }
    importedProfiles() { return this.doc.importedProfiles.slice(); }

    get executionEnabled() { return false; }
    toJSON() { return JSON.parse(JSON.stringify(this.doc)); }
  }

  return Object.freeze({ SCHEMA, SCHEMA_VERSION, STORAGE_KEY, RegistryError, EngineRegistry });
});
