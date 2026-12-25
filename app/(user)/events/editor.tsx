"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/Button";
import { errorMessage, field } from "../vacancies/shared";
import { eventsApi, type Event } from "./api";
import { instantToZonedInput, zonedInputToInstant, zoneLabel } from "./time";

const schema = z
  .object({
    title: z.string().trim().min(1, "Enter a title").max(200),
    description: z.string().max(5000),
    startsAt: z.string().min(1, "Choose a start"),
    endsAt: z.string().min(1, "Choose an end"),
    location: z.string().trim().min(1, "Enter a location").max(200),
    organizer: z.string().trim().min(1, "Enter the organizer").max(200),
    capacity: z.string().regex(/^\d{0,6}$/, "Capacity must be a whole number"),
  })
  .refine((v) => !v.startsAt || !v.endsAt || v.endsAt > v.startsAt, { path: ["endsAt"], message: "End must be after start" })
  .refine((v) => v.capacity === "" || (Number(v.capacity) >= 1 && Number(v.capacity) <= 100000), {
    path: ["capacity"], message: "Capacity is 1–100000, or blank for no limit",
  });
type Values = z.infer<typeof schema>;

export function EventEditor({ event, zone, done }: { event?: Event; zone: string; done: (event?: Event) => void }) {
  const client = useQueryClient();
  const [notice, setNotice] = useState("");
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: event?.title ?? "",
      description: event?.description ?? "",
      startsAt: event ? instantToZonedInput(event.startsAt, zone) : "",
      endsAt: event ? instantToZonedInput(event.endsAt, zone) : "",
      location: event?.location ?? "",
      organizer: event?.organizer ?? "",
      capacity: event?.capacity?.toString() ?? "",
    },
  });
  const save = useMutation({
    mutationFn: (values: Values) => {
      const input = {
        title: values.title,
        description: values.description,
        startsAt: zonedInputToInstant(values.startsAt, zone),
        endsAt: zonedInputToInstant(values.endsAt, zone),
        location: values.location,
        organizer: values.organizer,
        capacity: values.capacity ? Number(values.capacity) : null,
      };
      return event ? eventsApi.update(event.id, { ...input, version: event.version }) : eventsApi.create(input);
    },
    onSuccess: (result) => {
      client.invalidateQueries({ queryKey: ["events"] });
      toast.success(event ? "Event updated" : "Event published");
      done(result);
    },
    onError: (error) => setNotice(errorMessage(error)),
  });
  const errors = form.formState.errors;
  const error = (name: keyof Values) =>
    errors[name] && <span role="alert" className="block text-red-600">{errors[name]?.message}</span>;
  return (
    <form noValidate aria-label={event ? "Edit event" : "New event"} className="space-y-3 text-sm"
      onSubmit={form.handleSubmit((values) => { setNotice(""); save.mutate(values); })}>
      <h2 className="text-xl font-semibold">{event ? "Edit event" : "New event"}</h2>
      {notice && <p role="alert" className="text-red-600">{notice}</p>}
      <fieldset disabled={save.isPending} className="space-y-3">
        <label className="block">Title<input className={field} maxLength={200} {...form.register("title")} />{error("title")}</label>
        <label className="block">Description<textarea className={field} rows={4} maxLength={5000} {...form.register("description")} /></label>
        <p className="text-textSecondary">Times are in {zoneLabel(zone)}.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">Starts<input className={field} type="datetime-local" {...form.register("startsAt")} />{error("startsAt")}</label>
          <label className="block">Ends<input className={field} type="datetime-local" {...form.register("endsAt")} />{error("endsAt")}</label>
        </div>
        <label className="block">Location<input className={field} maxLength={200} {...form.register("location")} />{error("location")}</label>
        <label className="block">Organizer<input className={field} maxLength={200} {...form.register("organizer")} />{error("organizer")}</label>
        <label className="block">Capacity (blank for no limit)<input className={field} inputMode="numeric" {...form.register("capacity")} />{error("capacity")}</label>
        {event && event.attending > 0 && <p className="text-textSecondary">{event.attending} people are attending; capacity cannot go below that.</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{save.isPending ? "Saving…" : event ? "Save changes" : "Publish event"}</Button>
          <Button type="button" onClick={() => done(event)}>Discard</Button>
        </div>
      </fieldset>
    </form>
  );
}

export function CancelEvent({ event, done }: { event: Event; done: (event: Event) => void }) {
  const client = useQueryClient();
  const [reason, setReason] = useState("");
  const cancel = useMutation({
    mutationFn: () => eventsApi.cancel(event.id, event.version, reason.trim()),
    onSuccess: (result) => {
      client.invalidateQueries({ queryKey: ["events"] });
      toast.success("Event cancelled. Attendees will be emailed.");
      done(result);
    },
  });
  return (
    <fieldset disabled={cancel.isPending} className="space-y-2 rounded-lg border border-borderPrimary p-3 text-sm">
      <legend className="font-semibold">Cancel event</legend>
      <label className="block">Reason (shown to everyone and emailed to the {event.attending} attending)
        <textarea className={field} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {cancel.error && <p role="alert" className="text-red-600">{errorMessage(cancel.error)}</p>}
      <Button type="button" disabled={!reason.trim()} onClick={() => cancel.mutate()}>
        {cancel.isPending ? "Cancelling…" : "Cancel this event"}
      </Button>
      <p className="text-textSecondary">Cancelling is final. RSVPs are kept as they were.</p>
    </fieldset>
  );
}
