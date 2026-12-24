'use strict'
// Required first, before the connector: the luck of its questions comes from node:crypto. Here it gets a fixed beginning, so that
// every run plays the same hands, and a failure can be repeated.
const crypto = require('node:crypto'), { RNG } = require('../../app/engine/engine.js'), luck = new RNG(20261224)
crypto.randomInt = (most) => Math.floor(luck.next() * most)
