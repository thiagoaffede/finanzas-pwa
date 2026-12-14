import { expect, it } from "vitest";
import { productPatch, itemPatch } from "@/lib/hogar/schemas";
it("editar no pisa lo guardado con valores por defecto", () => {
  expect(productPatch.parse({ coopeCode: "1" })).toEqual({ coopeCode: "1" });
  expect(itemPatch.parse({ status: "carrito" })).toEqual({ status: "carrito" });
});
