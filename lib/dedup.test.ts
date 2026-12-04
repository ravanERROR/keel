import assert from "node:assert/strict";
import test from "node:test";
import { findDuplicate, normalizePhone } from "./dedup.ts";

const priya = {
  email: "Priya.Nair@example.com",
  phone: "+1 (512) 555-0142",
  fullName: "Priya Nair",
  profileUrl: "http://127.0.0.1:4187/board/priya-nair",
};

test("phone normalization drops formatting and a leading US country code", () => {
  assert.equal(normalizePhone("+1 (512) 555-0142"), "5125550142");
});

test("email match wins before phone", () => {
  const hit = findDuplicate(
    { ...priya, phone: "000", profileUrl: "http://other.example/x" },
    [priya],
  );
  assert.equal(hit?.reason, "email");
});

test("a second email or phone still matches the saved contact", () => {
  const hit = findDuplicate(
    {
      email: "other@example.com, Priya.Nair@example.com",
      phone: "+17373219268",
      fullName: "Someone Else",
      profileUrl: "http://other.example/x",
    },
    [priya],
  );
  assert.equal(hit?.reason, "email");

  const byPhone = findDuplicate(
    {
      email: "other@example.com",
      phone: "+19995550199, +1 (512) 555-0142",
      fullName: "Someone Else",
      profileUrl: "http://other.example/x",
    },
    [priya],
  );
  assert.equal(byPhone?.reason, "phone");
});

test("phone match ignores formatting", () => {
  const hit = findDuplicate(
    {
      email: "other@example.com",
      phone: "512.555.0142",
      fullName: "Someone Else",
      profileUrl: "http://other.example/x",
    },
    [priya],
  );
  assert.equal(hit?.reason, "phone");
});

test("name and profile url match when contact details differ", () => {
  const hit = findDuplicate(
    {
      email: "other@example.com",
      phone: "7375550198",
      fullName: "  priya   nair ",
      profileUrl: "http://127.0.0.1:4187/board/priya-nair/",
    },
    [{ ...priya, email: "old@example.com", phone: "111" }],
  );
  assert.equal(hit?.reason, "name_url");
});

test("a close first name with the same surname is a fuzzy duplicate", () => {
  const hit = findDuplicate(
    {
      email: "priya.nair+alt@example.com",
      phone: "7375550101",
      fullName: "Priyaa Nair",
      profileUrl: "http://127.0.0.1:4187/board/priya-alt",
    },
    [priya],
  );
  assert.equal(hit?.reason, "fuzzy_name");
});

test("a different first name with the same surname is not a fuzzy duplicate", () => {
  const hit = findDuplicate(
    {
      email: "other@example.com",
      phone: "7375550102",
      fullName: "Meera Nair",
      profileUrl: "http://127.0.0.1:4187/board/meera",
    },
    [priya],
  );
  assert.equal(hit, null);
});

test("the same external profile ID is a duplicate", () => {
  const incoming = {
    fullName: "Jane Doe",
    email: "",
    phone: "",
    profileUrl: "https://www.linkedin.com/in/jane-doe/",
    externalId: "jane-doe",
    source: "LinkedIn",
  };
  const existing = [{ ...incoming, externalId: "jane-doe" }];
  assert.deepEqual(findDuplicate(incoming, existing), {
    record: existing[0],
    reason: "external_id",
  });
});

test("a new person is not a duplicate", () => {
  const hit = findDuplicate(
    {
      email: "marcus.hale@example.com",
      phone: "+1 (737) 555-0198",
      fullName: "Marcus Hale",
      profileUrl: "http://127.0.0.1:4187/board/marcus-hale",
    },
    [priya],
  );
  assert.equal(hit, null);
});
