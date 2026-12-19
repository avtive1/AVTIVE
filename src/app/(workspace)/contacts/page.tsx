import { getContactsWorkspaceBundle } from "@/features/contacts/contacts.queries";
import { ContactsWorkspace } from "@/features/contacts/components/ContactsWorkspace";

export const dynamic = "force-dynamic";

export default async function ContactsPage() {
  const bundle = await getContactsWorkspaceBundle();

  return (
    <ContactsWorkspace
      profile={bundle.profile}
      initialContacts={bundle.contacts}
      initialTags={bundle.tags}
      tablesReady={bundle.tablesReady}
      permissions={bundle.permissions}
    />
  );
}
