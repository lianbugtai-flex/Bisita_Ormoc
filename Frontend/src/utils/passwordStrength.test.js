import assert from "node:assert/strict";
import test from "node:test";
import { getPasswordStrength } from "./passwordStrength.js";

test("passwords shorter than 8 characters are weak", () => {
  assert.equal(getPasswordStrength("Abc123!").label, "Weak");
});

test("passwords meeting the minimum length without enough character variety are fair", () => {
  assert.equal(getPasswordStrength("abcdefgh").label, "Fair");
});

test("8-character passwords with varied characters are strong", () => {
  assert.equal(getPasswordStrength("Abc123!x").label, "Strong");
});

test("long passwords with varied characters are strong", () => {
  assert.equal(getPasswordStrength("StrongPass123!").label, "Strong");
});

test("long passphrases can be strong without character composition rules", () => {
  assert.equal(getPasswordStrength("thisisaverylongpassphrase").label, "Strong");
});
