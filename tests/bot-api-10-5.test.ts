import { expect, test } from "bun:test";
import { Bot } from "gramio";
import { TelegramTestEnvironment } from "../src/index.ts";

test("getMe exposes required BotFullInfo flags and setMySettings preserves false", async () => {
	const bot = new Bot("test");
	const env = new TelegramTestEnvironment(bot);
	const original = await bot.api.getMe();
	expect(original.has_topic_sidebar).toBe(false);
	expect(original.supports_inline_queries).toBe(false);
	await bot.api.setMySettings({
		supports_inline_queries: true,
		inline_query_placeholder: "Search",
		has_topic_sidebar: true,
	});
	expect(await bot.api.getMe()).toMatchObject({
		supports_inline_queries: true,
		inline_query_placeholder: "Search",
		has_topic_sidebar: true,
	});
	await bot.api.setMySettings({
		supports_inline_queries: false,
		inline_query_placeholder: "",
	});
	const updated = await bot.api.getMe();
	expect(updated.supports_inline_queries).toBe(false);
	expect(updated.inline_query_placeholder).toBeUndefined();
	expect(original.supports_inline_queries).toBe(false);
	expect(updated.id).toBe(original.id);
	env.dispose();
});

test("widget sends and edits preserve public/shared data and independent chat data", async () => {
	const bot = new Bot("test");
	const env = new TelegramTestEnvironment(bot);
	const user = env.createUser();
	const first = await bot.api.sendWidget({
		chat_id: user.payload.id,
		html: "<b>Hello</b>",
		is_shared: true,
		public_data: "v1",
		chat_data: "first",
	});
	const widgetId = first.widget?.id;
	if (!widgetId) throw new Error("Expected shared widget id");
	const second = await bot.api.sendSharedWidget({
		chat_id: user.payload.id,
		widget_id: widgetId,
		chat_data: "second",
	});
	expect(
		await bot.api.editMessageWidgetData({
			chat_id: user.payload.id,
			message_id: first.message_id,
			public_data: "v2",
			chat_data: "",
		}),
	).toBe(true);
	expect(
		env.message(user.payload.id, second.message_id)?.payload.widget,
	).toMatchObject({ public_data: "v2", chat_data: "second" });
	expect(
		env.message(user.payload.id, first.message_id)?.payload.widget?.chat_data,
	).toBe("");
	await bot.api.editSharedWidgetData({ widget_id: widgetId, public_data: "" });
	expect(
		env.message(user.payload.id, second.message_id)?.payload.widget
			?.public_data,
	).toBe("");
	expect(first.widget?.public_data).toBe("v1");
	expect(env.lastBotMessage()?.payload.message_id).toBe(second.message_id);
	await expect(
		bot.api.sendSharedWidget({
			chat_id: user.payload.id,
			widget_id: "missing",
		}),
	).rejects.toThrow("widget not found");
	await expect(
		bot.api.editMessageWidgetData({
			chat_id: user.payload.id,
			message_id: 99999,
			chat_data: "x",
		}),
	).rejects.toThrow("widget message not found");
	env.dispose();
});
