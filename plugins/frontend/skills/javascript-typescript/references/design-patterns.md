# Design patterns in modern JavaScript

Most classic patterns shrink to a function, a module or a closure. Name the problem first, and reach for a pattern only when plain code has started to hurt.

| Problem | Use | Avoid |
| --- | --- | --- |
| Hide internals | Module with unexported values | IIFE module pattern |
| One shared instance | Value created in a module or passed in | Singleton class with `getInstance()` |
| Create configured objects | Factory function | Factory for what an object literal can do |
| Notify many listeners | Typed emitter, `EventTarget`, signals or a store | Hand-rolled bus used for one-to-one calls |
| Many objects talking to each other | Mediator, middleware chain | Mediator that grows into a god object |
| Undo, queue or log operations | Command objects | Commands around ordinary calls |
| Intercept property access | `Proxy` with `Reflect` | `Proxy` in hot paths or for plain validation |
| Share behaviour | Composition, plain functions | Mixins, deep inheritance |
| Share methods across instances | Class methods | Editing prototypes by hand |
| Many near-identical objects | Shared immutable part in a `Map` | Doing this without a memory profile |
| Pass data through many layers | Explicit parameter, DI or framework context | Mutable global |

## Singleton

An ES module is evaluated once per module graph, so an exported value is already shared. Mutable singletons hide dependencies and leak state between tests. On a server they also leak state between users, so never keep per-request data at module level.

Export a factory, create the instance in the entry point and pass it down:

```ts
export function createCache({ ttlMs }: { ttlMs: number }) {
  const entries = new Map<string, Entry>();
  return {
    get: (key: string) => entries.get(key),
    set: (key: string, entry: Entry) => void entries.set(key, entry),
  };
}
export type Cache = ReturnType<typeof createCache>;
```

`Object.freeze` is shallow and doesn't protect closures or module variables.

## Factory

Useful when creation depends on environment or configuration, or needs private state in a closure. Every call allocates new method closures, so for thousands of instances use a class, whose methods live on the prototype.

## Observer

Return an unsubscribe function and iterate over a copy, so that a listener can unsubscribe while being notified:

```ts
export function createEmitter<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    subscribe(listener: (value: T) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    emit(value: T) {
      for (const listener of [...listeners]) listener(value);
    },
  };
}
```

Decide what happens when a listener throws. Forgotten unsubscribes are the usual memory leak. For streams with debouncing, merging or retries, use a library such as RxJS if the project has it.

## Mediator and middleware

Participants know only the mediator. A middleware chain (Express, Koa, Redux) is the common form: each step handles the request, changes it, or calls `next`. Keep steps small and make their order explicit. With two participants, call directly.

## Command

Worth it when an operation must be stored: undo/redo, queues, macros, audit logs. A command is data plus `execute` and, for undo, `undo`. If commands must survive serialization, store `{ type, payload }` and keep the handlers in a map.

## Proxy

Fits reactivity, access logging, lazy loading and API facades. Use `Reflect.get(target, key, receiver)` and `Reflect.set(...)` so getters and inheritance keep working. A `set` trap must return `true` on success: returning a falsy value throws in strict mode. Objects with private fields and built-ins such as `Map` break when their methods run on a proxy. For validating input, use a schema.

## Mixins and prototypes

`Object.assign(Class.prototype, mixin)` hides where methods come from, collides on names and is invisible to TypeScript. Compose objects or import functions. Never extend built-in prototypes. Prefer one level of `extends` at most, and only for a true "is a" relation (`class HttpError extends Error`).

## Flyweight

Split intrinsic data (shared, immutable) from extrinsic data (per item), keep the shared part in a `Map` by key and hold a reference to it. Spreading the shared object into each item copies its properties and loses the saving.
