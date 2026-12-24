'use strict'

/** Something the user can read as it is: message = what happened and what to do next. */
class UserError extends Error {
  constructor(code, message) { super(message); this.name = 'UserError'; this.code = code }
}

/** An action that was not carried out. Nothing changed at the table. */
class Refusal extends Error {
  constructor(code, message) { super(message); this.name = 'Refusal'; this.code = code }
}

/** An action was carried out but the table does not agree with it. The table must not go on. */
class SyncError extends Error {
  constructor(message) { super(message); this.name = 'SyncError'; this.code = 'sync' }
}

module.exports = { UserError, Refusal, SyncError }
