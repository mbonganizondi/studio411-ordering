"use client";
import { removeStaff, saveStaff } from "@/app/admin/actions";
import { ActionButton, RowForm, type FieldDef } from "./ui";
export function StaffForm({ id, values, roles, locations }: { id?: string; values: Record<string, unknown>; roles: [string, string][]; locations: [string, string][] }) {
  const f: FieldDef[] = [{ name: "display_name", label: "Name" }, ...(id ? [] : [{ name: "email", label: "Email they use on the shop", type: "email" } as FieldDef]), { name: "role_key", label: "Role", type: "select", options: roles }, { name: "location_id", label: "Location", type: "select", options: [["", "All locations"], ...locations] }, ...(id ? [{ name: "is_active", label: "Can sign in", type: "check" } as FieldDef] : [])];
  return <><RowForm table="staff" id={id} values={values} fields={f} onAction={saveStaff} button={id ? "Save" : "Add"} />{id && <div className="mt-4"><ActionButton className="btn btn-danger btn-sm" confirm="Remove their access?" run={() => removeStaff(id)}>Remove</ActionButton></div>}</>;
}
