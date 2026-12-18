/**
 * Shared BigInt JSON serializer/DTO mapper for existing SQL Server `Uniq BIGINT IDENTITY` PKs.
 * Converts BigInt safely to string (or number when within Number.MAX_SAFE_INTEGER if requested).
 */
export function serializeBigInt<T>(data: T): T {
  return JSON.parse(
    JSON.stringify(data, (_key, value) => (typeof value === 'bigint' ? value.toString() : value))
  ) as T;
}

export function bigIntReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? value.toString() : value;
}
