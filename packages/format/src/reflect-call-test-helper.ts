export function reflectCall(target: CallableFunction, receiver: unknown, argumentsList: unknown[]): unknown {
  const result: unknown = Reflect.apply(target, receiver, argumentsList)
  return result
}
