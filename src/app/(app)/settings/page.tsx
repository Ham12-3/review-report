export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold">Settings</h1>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="rounded-md border border-line bg-white p-5">
          <h2 className="text-lg font-bold">Business profile</h2>
          <div className="mt-4 space-y-3">
            <input className="h-10 w-full rounded-md border border-line px-3 text-sm" defaultValue="Demo Local Business" />
            <input className="h-10 w-full rounded-md border border-line px-3 text-sm" defaultValue="Clinic" />
          </div>
        </section>
        <section className="rounded-md border border-line bg-white p-5">
          <h2 className="text-lg font-bold">Reply tone</h2>
          <select className="mt-4 h-10 w-full rounded-md border border-line px-3 text-sm" defaultValue="professional">
            <option value="professional">Professional</option>
            <option value="warm">Warm</option>
            <option value="friendly">Friendly</option>
            <option value="luxury">Luxury</option>
            <option value="short_direct">Short and direct</option>
          </select>
        </section>
      </div>
    </div>
  );
}
