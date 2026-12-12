import type { PolygonData } from "@geoarrow/schema";
import * as arrow from "apache-arrow";
import { describe, expect, it } from "vitest";
import { area, signedArea } from "../src/area.js";

type Ring = number[][];

function rectangle(x: number, y: number, width: number, height: number): Ring {
  return [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
    [x, y],
  ];
}

function polygons(input: Ring[][]): PolygonData {
  const coordinates: number[] = [];
  const ringOffsets = [0];
  const polygonOffsets = [0];
  for (const rings of input) {
    for (const ring of rings) {
      for (const coordinate of ring) coordinates.push(...coordinate);
      ringOffsets.push(coordinates.length / 2);
    }
    polygonOffsets.push(ringOffsets.length - 1);
  }

  const values = arrow.makeData({
    type: new arrow.Float64(),
    data: Float64Array.from(coordinates),
  });
  const points = arrow.makeData({
    type: new arrow.FixedSizeList(2, new arrow.Field("xy", values.type, false)),
    length: coordinates.length / 2,
    child: values,
  });
  const rings = arrow.makeData({
    type: new arrow.List(new arrow.Field("vertices", points.type, false)),
    length: ringOffsets.length - 1,
    valueOffsets: Int32Array.from(ringOffsets),
    child: points,
  });
  return arrow.makeData({
    type: new arrow.List(new arrow.Field("rings", rings.type, false)),
    length: input.length,
    valueOffsets: Int32Array.from(polygonOffsets),
    child: rings,
  });
}

describe("polygon area", () => {
  const shell = rectangle(10, 20, 12, 9);
  const hole = rectangle(11, 21, 2, 3);
  const second = rectangle(17, 24, 3, 2);

  it("subtracts one or more holes regardless of their winding", () => {
    const data = polygons([
      [shell, hole],
      [shell, [...hole].reverse(), [...second].reverse()],
    ]);

    expect(Array.from(area(data).values)).toEqual([102, 96]);
    expect(Array.from(signedArea(data).values)).toEqual([-102, -96]);
  });

  it("uses the exterior ring's sign and preserves simple and empty polygons", () => {
    const data = polygons([[[...shell].reverse(), hole, second], [shell], []]);
    const vector = new arrow.Vector([data]);

    expect(Array.from(area(vector))).toEqual([96, 108, 0]);
    expect(Array.from(signedArea(vector))).toEqual([96, -108, 0]);
  });
});
