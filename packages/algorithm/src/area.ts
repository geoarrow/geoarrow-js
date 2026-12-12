import type { PolygonData, PolygonVector } from "@geoarrow/schema";
import {
  getLineStringChild,
  getPointChild,
  getPolygonChild,
} from "@geoarrow/schema";
import { getPolygonSignedArea } from "@math.gl/polygon";
import * as arrow from "apache-arrow";

function polygonSignedArea(data: PolygonData, geomIndex: number): number {
  const firstRing = data.valueOffsets[geomIndex];
  const endRing = data.valueOffsets[geomIndex + 1];
  if (firstRing === endRing) return 0;

  const rings = getPolygonChild(data);
  const points = getLineStringChild(rings);
  const { values } = getPointChild(points);
  const size = points.type.listSize;
  const offsets = rings.valueOffsets;
  const ringArea = (i: number) =>
    getPolygonSignedArea(values, {
      size,
      start: offsets[i] * size,
      end: offsets[i + 1] * size,
    });

  const exterior = ringArea(firstRing);
  const direction = exterior < 0 ? -1 : 1;
  let result = exterior;
  // Interior rings subtract area regardless of their winding.
  for (let i = firstRing + 1; i < endRing; i++) {
    result -= direction * Math.abs(ringArea(i));
  }

  return result;
}

/**
 * Compute the unsigned area of the polygon input, excluding holes.
 */
export function area(input: PolygonData): arrow.Data<arrow.Float>;
export function area(input: PolygonVector): arrow.Vector<arrow.Float>;

export function area(
  input: PolygonData | PolygonVector,
): arrow.Data<arrow.Float> | arrow.Vector<arrow.Float> {
  if ("data" in input) {
    return new arrow.Vector(input.data.map((polygonData) => area(polygonData)));
  }

  const result = new Float64Array(input.length);
  for (let geomIndex = 0; geomIndex < input.length; geomIndex++) {
    result[geomIndex] = Math.abs(polygonSignedArea(input, geomIndex));
  }

  return arrow.makeData({
    type: new arrow.Float(arrow.Precision.DOUBLE),
    length: input.length,
    nullCount: input.nullCount,
    nullBitmap: input.nullBitmap,
    data: result,
  });
}

/**
 * Compute the signed area of the polygon input, excluding holes. The sign
 * follows the exterior ring (positive for clockwise winding).
 */
export function signedArea(input: PolygonData): arrow.Data<arrow.Float>;
export function signedArea(input: PolygonVector): arrow.Vector<arrow.Float>;

export function signedArea(
  input: PolygonData | PolygonVector,
): arrow.Data<arrow.Float> | arrow.Vector<arrow.Float> {
  if ("data" in input) {
    return new arrow.Vector(
      input.data.map((polygonData) => signedArea(polygonData)),
    );
  }

  const result = new Float64Array(input.length);
  for (let geomIndex = 0; geomIndex < input.length; geomIndex++) {
    result[geomIndex] = polygonSignedArea(input, geomIndex);
  }

  return arrow.makeData({
    type: new arrow.Float(arrow.Precision.DOUBLE),
    length: input.length,
    nullCount: input.nullCount,
    nullBitmap: input.nullBitmap,
    data: result,
  });
}
