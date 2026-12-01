export type NodeId = number;
export type EdgeId = string;

export function edgeId(a: NodeId, b: NodeId): EdgeId {
  return a < b ? `${a},${b}` : `${b},${a}`;
}
