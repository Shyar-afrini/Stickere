// TypeScript 6 no longer loads every @types package by default: name Jest's globals for the test files, and Node's
// for the tests that use Node modules (they run in Node).
/// <reference types="jest" />
/// <reference types="node" />
