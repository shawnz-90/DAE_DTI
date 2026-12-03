import { FieldVisibilitySettings } from "@/components/field-visibility-settings";
import { getFieldVisibilityRules } from "@/lib/field-visibility-store";
export const dynamic = "force-dynamic";
export default function FieldsSettingsPage() { return <FieldVisibilitySettings rules={getFieldVisibilityRules()} />; }
