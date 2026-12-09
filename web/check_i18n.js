/* Finds a text of the page that has no French in fr.js, and a French text that the page does not use.
 *
 *   node web/check_i18n.js
 *
 * It reads the T("...") and N("...") texts of app.js, the elements with data-t
 * of index.html, and the ids of the rule register. */
"use strict";
var fs = require("fs"), path = require("path");
var FR = require("./fr.js");
var app = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
var html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");

var keys = {}, m;
var re = /\b[TN]\(\s*"((?:[^"\\]|\\.)*)"/g;
while ((m = re.exec(app))) keys[JSON.parse('"' + m[1] + '"')] = 1;
re = /<(\w+)(?:\s[^>]*)?\sdata-t>([\s\S]*?)<\/\1>/g;
while ((m = re.exec(html))) keys[m[2].trim()] = 1;

var missing = Object.keys(keys).filter(function (k) { return !(k in FR.text); });
var unused = Object.keys(FR.text).filter(function (k) { return !(k in keys); });
var ids = [];
re = /^\s+([QFC]\d+): \[/gm;
while ((m = re.exec(app))) ids.push(m[1]);
var noRule = ids.filter(function (id) { return !FR.rules[id] || FR.rules[id].length !== 3; });
var badArgs = Object.keys(FR.text).filter(function (k) {
  var a = (k.match(/\{\d\}/g) || []).sort().join(), b = (FR.text[k].match(/\{\d\}/g) || []).sort().join();
  return a !== b;
});

console.log(Object.keys(keys).length + " texts in the page, " + Object.keys(FR.text).length + " in fr.js, " + ids.length + " rules");
missing.forEach(function (k) { console.log("NO FRENCH: " + JSON.stringify(k)); });
unused.forEach(function (k) { console.log("NOT USED:  " + JSON.stringify(k)); });
noRule.forEach(function (k) { console.log("NO FRENCH RULE: " + k); });
badArgs.forEach(function (k) { console.log("DIFFERENT {n}: " + JSON.stringify(k)); });
var bad = missing.length + unused.length + noRule.length + badArgs.length;
console.log(bad ? "FAILED: " + bad : "OK");
process.exit(bad ? 1 : 0);
