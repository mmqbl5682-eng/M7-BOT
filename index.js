
require("dotenv").config();

const {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AuditLogEvent
} = require("discord.js");

const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  entersState
} = require("@discordjs/voice");

const play = require("play-dl");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildVoiceStates
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.GuildMember,
    Partials.User
  ]
});

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error("Missing bot credentials");
  process.exit(1);
}

const musicStates = new Map();
const giveaways = new Map();
const ticketChannels = new Map();
const trustedUsers = new Set();

const commands = [
  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check bot response"),

  new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Ban a member")
    .addUserOption(option =>
      option.setName("user")
        .setDescription("Member")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("reason")
        .setDescription("Reason")),

  new SlashCommandBuilder()
    .setName("kick")
    .setDescription("Kick a member")
    .addUserOption(option =>
      option.setName("user")
        .setDescription("Member")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("reason")
        .setDescription("Reason")),

  new SlashCommandBuilder()
    .setName("timeout")
    .setDescription("Timeout a member")
    .addUserOption(option =>
      option.setName("user")
        .setDescription("Member")
        .setRequired(true))
    .addIntegerOption(option =>
      option.setName("minutes")
        .setDescription("Minutes")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(40320)),

  new SlashCommandBuilder()
    .setName("clear")
    .setDescription("Delete messages")
    .addIntegerOption(option =>
      option.setName("amount")
        .setDescription("Amount from 1 to 100")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(100)),

  new SlashCommandBuilder()
    .setName("lock")
    .setDescription("Lock this channel"),

  new SlashCommandBuilder()
    .setName("unlock")
    .setDescription("Unlock this channel"),

  new SlashCommandBuilder()
    .setName("ticket")
    .setDescription("Create a support ticket"),

  new SlashCommandBuilder()
    .setName("close")
    .setDescription("Close this ticket"),

  new SlashCommandBuilder()
    .setName("giveaway")
    .setDescription("Start a giveaway")
    .addStringOption(option =>
      option.setName("prize")
        .setDescription("Giveaway prize")
        .setRequired(true))
    .addIntegerOption(option =>
      option.setName("minutes")
        .setDescription("Duration in minutes")
        .setRequired(true)
        .setMinValue(1))
    .addIntegerOption(option =>
      option.setName("winners")
        .setDescription("Number of winners")
        .setRequired(true)
        .setMinValue(1)),
  new SlashCommandBuilder()
    .setName("play")
    .setDescription("Play music")
    .addStringOption(option =>
      option.setName("song")
        .setDescription("Song name or URL")
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName("pause")
    .setDescription("Pause music"),

  new SlashCommandBuilder()
    .setName("resume")
    .setDescription("Resume music"),

  new SlashCommandBuilder()
    .setName("skip")
    .setDescription("Skip current song"),

  new SlashCommandBuilder()
    .setName("stop")
    .setDescription("Stop music"),

  new SlashCommandBuilder()
    .setName("queue")
    .setDescription("Show music queue"),

  new SlashCommandBuilder()
    .setName("volume")
    .setDescription("Set music volume")
    .addIntegerOption(option =>
      option.setName("amount")
        .setDescription("Volume from 1 to 100")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(100)),

  new SlashCommandBuilder()
    .setName("leave")
    .setDescription("Leave voice channel"),
  
].map(command => command.toJSON());

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);

  await rest.put(
    Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
    { body: commands }
  );

  console.log("M7 commands registered");
}

client.once("ready", async () => {
  console.log(`${client.user.tag} is online`);
  try {
    await registerCommands();
  } catch (error) {
    console.error("Command registration failed:", error);
  }
});

// ===============================
// M7 - MODERATION SYSTEM
// ===============================

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  try {
    if (commandName === "ping") {
      return interaction.reply({
        content: `🏓 Pong! ${client.ws.ping}ms`,
        ephemeral: true
      });
    }

    if (commandName === "ban") {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.BanMembers)) {
        return interaction.reply({
          content: "❌ ما عندك صلاحية حظر الأعضاء.",
          ephemeral: true
        });
      }

      const user = interaction.options.getUser("user");
      const reason = interaction.options.getString("reason") || "No reason";

      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (member && !member.bannable) {
        return interaction.reply({
          content: "❌ لا أستطيع حظر هذا العضو. تحقق من صلاحيات البوت وترتيب الرتب.",
          ephemeral: true
        });
      }

      await interaction.guild.members.ban(user.id, { reason });

      return interaction.reply({
        content: `🔨 تم حظر **${user.tag}**\nالسبب: ${reason}`
      });
    }

    if (commandName === "kick") {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.KickMembers)) {
        return interaction.reply({
          content: "❌ ما عندك صلاحية طرد الأعضاء.",
          ephemeral: true
        });
      }

      const user = interaction.options.getUser("user");
      const reason = interaction.options.getString("reason") || "No reason";

      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (!member || !member.kickable) {
        return interaction.reply({
          content: "❌ لا أستطيع طرد هذا العضو.",
          ephemeral: true
        });
      }

      await member.kick(reason);

      return interaction.reply({
        content: `👢 تم طرد **${user.tag}**\nالسبب: ${reason}`
      });
    }

    if (commandName === "timeout") {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) {
        return interaction.reply({
          content: "❌ ما عندك صلاحية إعطاء تايم أوت.",
          ephemeral: true
        });
      }

      const user = interaction.options.getUser("user");
      const minutes = interaction.options.getInteger("minutes");

      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (!member || !member.moderatable) {
        return interaction.reply({
          content: "❌ لا أستطيع إعطاء هذا العضو تايم أوت.",
          ephemeral: true
        });
      }

      await member.timeout(minutes * 60 * 1000, "M7 moderation");

      return interaction.reply({
        content: `⏳ تم إعطاء ${user} تايم أوت لمدة **${minutes} دقيقة**.`
      });
    }

    if (commandName === "clear") {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) {
        return interaction.reply({
          content: "❌ ما عندك صلاحية حذف الرسائل.",
          ephemeral: true
        });
      }

      const amount = interaction.options.getInteger("amount");

      if (!interaction.channel || !interaction.channel.isTextBased()) {
        return interaction.reply({
          content: "❌ هذا الأمر يعمل داخل القنوات النصية فقط.",
          ephemeral: true
        });
      }

      const deleted = await interaction.channel.bulkDelete(amount, true);

      return interaction.reply({
        content: `🧹 تم حذف ${deleted.size} رسالة.`,
        ephemeral: true
      });
    }

    if (commandName === "lock") {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels)) {
        return interaction.reply({
          content: "❌ ما عندك صلاحية قفل القنوات.",
          ephemeral: true
        });
      }

      await interaction.channel.permissionOverwrites.edit(
        interaction.guild.roles.everyone,
        { SendMessages: false }
      );

      return interaction.reply("🔒 تم قفل القناة.");
    }

    if (commandName === "unlock") {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels)) {
        return interaction.reply({
          content: "❌ ما عندك صلاحية فتح القنوات.",
          ephemeral: true
        });
      }

      await interaction.channel.permissionOverwrites.edit(
        interaction.guild.roles.everyone,
        { SendMessages: null }
      );

      return interaction.reply("🔓 تم فتح القناة.");
    }

  } catch (error) {
    console.error("M7 command error:", error);

    const message = {
      content: "❌ حدث خطأ أثناء تنفيذ الأمر.",
      ephemeral: true
    };

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(message).catch(() => {});
    } else {
      await interaction.reply(message).catch(() => {});
    }
  }
});

// ===============================
// M7 - TICKET SYSTEM
// ===============================

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === "ticket") {
      const guild = interaction.guild;
      const existing = guild.channels.cache.find(
        channel =>
          channel.name === `ticket-${interaction.user.id}` &&
          channel.type === ChannelType.GuildText
      );

      if (existing) {
        return interaction.reply({
          content: `🎫 عندك تذكرة مفتوحة بالفعل: ${existing}`,
          ephemeral: true
        });
      }

      const channel = await guild.channels.create({
        name: `ticket-${interaction.user.id}`,
        type: ChannelType.GuildText,
        permissionOverwrites: [
          {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
          },
          {
            id: interaction.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory
            ]
          },
          {
            id: client.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ManageChannels,
              PermissionFlagsBits.ReadMessageHistory
            ]
          }
        ]
      });

      const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle("🎫 M7 Support")
        .setDescription(
          `أهلاً ${interaction.user}\n\nاكتب مشكلتك وسيقوم فريق الإدارة بمساعدتك.\n\nاضغط زر إغلاق التذكرة عند الانتهاء.`
        )
        .setFooter({ text: "M7 Support System" });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("m7_ticket_close")
          .setLabel("إغلاق التذكرة")
          .setEmoji("🔒")
          .setStyle(ButtonStyle.Danger)
      );

      await channel.send({
        content: `${interaction.user}`,
        embeds: [embed],
        components: [row]
      });

      return interaction.reply({
        content: `✅ تم إنشاء تذكرتك: ${channel}`,
        ephemeral: true
      });
    }

    if (interaction.commandName === "close") {
      if (!interaction.channel.name.startsWith("ticket-")) {
        return interaction.reply({
          content: "❌ هذا الأمر يعمل داخل التذاكر فقط.",
          ephemeral: true
        });
      }

      if (
        !interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels) &&
        interaction.channel.name !== `ticket-${interaction.user.id}`
      ) {
        return interaction.reply({
          content: "❌ ليس لديك صلاحية إغلاق هذه التذكرة.",
          ephemeral: true
        });
      }

      await interaction.reply("🔒 سيتم إغلاق التذكرة خلال 5 ثوانٍ.");

      setTimeout(() => {
        interaction.channel.delete().catch(console.error);
      }, 5000);
    }

  } catch (error) {
    console.error("M7 ticket error:", error);

    const response = {
      content: "❌ حدث خطأ في نظام التذاكر.",
      ephemeral: true
    };

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(response).catch(() => {});
    } else {
      await interaction.reply(response).catch(() => {});
    }
  }
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isButton()) return;

  if (interaction.customId === "m7_ticket_close") {
    if (
      !interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels) &&
      interaction.channel.name !== `ticket-${interaction.user.id}`
    ) {
      return interaction.reply({
        content: "❌ لا يمكنك إغلاق هذه التذكرة.",
        ephemeral: true
      });
    }

    await interaction.reply("🔒 سيتم إغلاق التذكرة خلال 5 ثوانٍ.");

    setTimeout(() => {
      interaction.channel.delete().catch(console.error);
    }, 5000);
  }
});

// ===============================
// M7 - GIVEAWAY SYSTEM
// ===============================

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "giveaway") return;

  try {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({
        content: "❌ تحتاج صلاحية Manage Server لإنشاء سحب.",
        ephemeral: true
      });
    }

    const prize = interaction.options.getString("prize");
    const minutes = interaction.options.getInteger("minutes");
    const winnerCount = interaction.options.getInteger("winners");

    await interaction.deferReply({ ephemeral: true });

    const embed = new EmbedBuilder()
      .setColor(0xF1C40F)
      .setTitle("🎉 M7 GIVEAWAY")
      .setDescription(
        `**الجائزة:** ${prize}\n` +
        `**عدد الفائزين:** ${winnerCount}\n` +
        `**ينتهي بعد:** ${minutes} دقيقة\n\n` +
        "اضغط الزر للمشاركة!"
      )
      .setFooter({ text: "M7 Giveaway System" })
      .setTimestamp(Date.now() + minutes * 60 * 1000);

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("m7_giveaway_join")
        .setLabel("شارك بالسحب")
        .setEmoji("🎉")
        .setStyle(ButtonStyle.Success)
    );

    const message = await interaction.channel.send({
      embeds: [embed],
      components: [row]
    });

    giveaways.set(message.id, {
      prize,
      winnerCount,
      participants: new Set(),
      ended: false
    });

    await interaction.editReply("✅ تم إنشاء السحب بنجاح!");

    setTimeout(async () => {
      const data = giveaways.get(message.id);
      if (!data || data.ended) return;

      data.ended = true;

      const participants = [...data.participants];
      const winners = [];

      while (participants.length > 0 && winners.length < data.winnerCount) {
        const index = Math.floor(Math.random() * participants.length);
        winners.push(participants.splice(index, 1)[0]);
      }

      const endedEmbed = EmbedBuilder.from(embed)
        .setColor(0x95A5A6)
        .setTitle("🎊 انتهى السحب!")
        .setDescription(
          `**الجائزة:** ${data.prize}\n` +
          (winners.length
            ? `**الفائزون:** ${winners.map(id => `<@${id}>`).join(", ")}`
            : "لم يشارك أحد في السحب.")
        );

      await message.edit({
        embeds: [endedEmbed],
        components: []
      }).catch(console.error);

      if (winners.length) {
        await interaction.channel.send(
          `🎉 مبروك للفائزين: ${winners.map(id => `<@${id}>`).join(", ")}`
        );
      }

    }, minutes * 60 * 1000);

  } catch (error) {
    console.error("Giveaway error:", error);

    const response = {
      content: "❌ حدث خطأ أثناء إنشاء السحب.",
      ephemeral: true
    };

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(response).catch(() => {});
    } else {
      await interaction.reply(response).catch(() => {});
    }
  }
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isButton()) return;
  if (interaction.customId !== "m7_giveaway_join") return;

  const data = giveaways.get(interaction.message.id);

  if (!data || data.ended) {
    return interaction.reply({
      content: "❌ هذا السحب انتهى أو لم يعد متاحاً.",
      ephemeral: true
    });
  }

  if (data.participants.has(interaction.user.id)) {
    return interaction.reply({
      content: "⚠️ أنت مشارك بالفعل!",
      ephemeral: true
    });
  }

  data.participants.add(interaction.user.id);

  return interaction.reply({
    content: "🎉 تمت مشاركتك في السحب بنجاح!",
    ephemeral: true
  });
});

// ===============================
// M7 - ANTI SPAM SYSTEM
// ===============================

const spamTracker = new Map();

client.on("messageCreate", async message => {
  if (!message.guild || message.author.bot) return;

  try {
    const key = `${message.guild.id}-${message.author.id}`;
    const now = Date.now();

    const record = spamTracker.get(key) || {
      messages: [],
      lastMessage: ""
    };

    record.messages = record.messages.filter(
      timestamp => now - timestamp < 6000
    );

    record.messages.push(now);

    const repeated = record.lastMessage === message.content &&
      message.content.length > 0;

    record.lastMessage = message.content;
    spamTracker.set(key, record);

    const hasLink = /(https?:\/\/|discord\.gg\/)/i.test(message.content);

    if (record.messages.length >= 6 || repeated) {
      if (
        message.member &&
        message.member.permissions.has(PermissionFlagsBits.ManageMessages)
      ) return;

      await message.delete().catch(() => {});

      if (message.member?.moderatable) {
        await message.member.timeout(
          30 * 1000,
          "M7 Anti-Spam"
        ).catch(() => {});
      }

      const warning = await message.channel.send(
        `⚠️ ${message.author} تم رصد رسائل متكررة أو سبام.`
      ).catch(() => null);

      if (warning) {
        setTimeout(() => warning.delete().catch(() => {}), 5000);
      }

      record.messages = [];
      spamTracker.set(key, record);
      return;
    }

    if (hasLink && !message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      await message.delete().catch(() => {});

      return message.channel.send({
        content: `🚫 ${message.author} الروابط غير مسموحة هنا.`
      }).then(warning => {
        setTimeout(() => warning.delete().catch(() => {}), 5000);
      }).catch(() => {});
    }

  } catch (error) {
    console.error("M7 Anti-Spam error:", error);
  }
});

// ===============================
// M7 - ANTI NUKE MONITOR
// ===============================

const nukeTracker = new Map();

async function monitorNuke(guild, action, description) {
  try {
    await new Promise(resolve => setTimeout(resolve, 1200));

    const logs = await guild.fetchAuditLogs({
      type: action,
      limit: 1
    });

    const entry = logs.entries.first();
    if (!entry || !entry.executor) return;

    const actor = entry.executor;
    if (actor.id === client.user.id || actor.id === guild.ownerId) return;

    const key = `${guild.id}-${actor.id}-${action}`;
    const now = Date.now();

    const data = nukeTracker.get(key) || [];
    const recent = data.filter(time => now - time < 15000);
    recent.push(now);
    nukeTracker.set(key, recent);

    if (recent.length >= 3) {
      const alert = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle("🚨 M7 Anti-Nuke Alert")
        .setDescription(
          `**العضو:** <@${actor.id}>\n` +
          `**النشاط:** ${description}\n` +
          `**العمليات خلال 15 ثانية:** ${recent.length}\n\n` +
          "⚠️ يرجى مراجعة سجل التدقيق والتحقق من العضو."
        )
        .setTimestamp();

      const logChannelId = process.env.LOG_CHANNEL_ID;
const channel = logChannelId
  ? await guild.channels.fetch(logChannelId).catch(() => null)
  : null;

if (
  channel &&
  channel.isTextBased() &&
  channel.permissionsFor(client.user)?.has([
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.EmbedLinks
  ])
) {
  await channel.send({ embeds: [alert] });
}

      console.warn(
        `[M7 Anti-Nuke] ${actor.tag} - ${description} - ${recent.length}`
      );

      nukeTracker.set(key, []);
    }
  } catch (error) {
    console.error("M7 Anti-Nuke error:", error);
  }
}

client.on("channelDelete", channel => {
  monitorNuke(
    channel.guild,
    AuditLogEvent.ChannelDelete,
    "حذف قنوات"
  );
});

client.on("roleDelete", role => {
  monitorNuke(
    role.guild,
    AuditLogEvent.RoleDelete,
    "حذف رتب"
  );
});

client.on("guildBanAdd", ban => {
  monitorNuke(
    ban.guild,
    AuditLogEvent.MemberBanAdd,
    "حظر أعضاء"
  );
});

// ===============================
// M7 - MUSIC SYSTEM
// ===============================

async function playNext(guildId, textChannel) {
  const state = musicStates.get(guildId);
  if (!state) return;

  const song = state.queue.shift();

  if (!song) {
    state.player.stop();
    return;
  }

  try {
    const stream = await play.stream(song.url, {
      discordPlayerCompatibility: true
    });

    const resource = createAudioResource(stream.stream, {
      inputType: stream.type,
      inlineVolume: true
    });

    resource.volume.setVolume(state.volume);
    state.resource = resource;
    state.current = song;

    state.player.play(resource);

    await textChannel.send(`🎶 الآن يعمل: **${song.title}**`);
  } catch (error) {
    console.error("M7 Music stream error:", error);
    await textChannel.send("❌ تعذر تشغيل هذا المقطع.");
    playNext(guildId, textChannel);
  }
}

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  const name = interaction.commandName;

  if (![
    "play", "pause", "resume", "skip",
    "stop", "queue", "volume", "leave"
  ].includes(name)) return;

  try {
    if (name === "play") {
      await interaction.deferReply();

      const voiceChannel = interaction.member.voice.channel;

      if (!voiceChannel) {
        return interaction.editReply("❌ ادخل روم صوتي أولاً.");
      }

      const query = interaction.options.getString("song");

      let results;

      if (play.yt_validate(query) === "video") {
        const info = await play.video_basic_info(query);
        results = [{
          title: info.video_details.title,
          url: info.video_details.url
        }];
      } else {
        results = await play.search(query, {
          limit: 1,
          source: { youtube: "video" }
        });
      }

      if (!results.length) {
        return interaction.editReply("❌ لم أجد الأغنية.");
      }

      let state = musicStates.get(interaction.guildId);

      if (!state) {
        const connection = joinVoiceChannel({
          channelId: voiceChannel.id,
          guildId: interaction.guildId,
          adapterCreator: interaction.guild.voiceAdapterCreator,
          selfDeaf: true
        });

        await entersState(
          connection,
          VoiceConnectionStatus.Ready,
          20000
        );

        const player = createAudioPlayer();

        connection.subscribe(player);

        state = {
          connection,
          player,
          queue: [],
          current: null,
          resource: null,
          volume: 0.5,
          textChannel: interaction.channel
        };

        musicStates.set(interaction.guildId, state);

        player.on(AudioPlayerStatus.Idle, () => {
          playNext(interaction.guildId, state.textChannel);
        });

        player.on("error", error => {
          console.error("M7 Audio error:", error);
          playNext(interaction.guildId, state.textChannel);
        });
      }

      state.queue.push(results[0]);

      if (state.player.state.status === AudioPlayerStatus.Idle) {
        await playNext(interaction.guildId, interaction.channel);
      }

      return interaction.editReply(
        `✅ تمت إضافة **${results[0].title}** إلى قائمة التشغيل.`
      );
    }

    const state = musicStates.get(interaction.guildId);

    if (!state) {
      return interaction.reply({
        content: "❌ لا توجد موسيقى تعمل حالياً.",
        ephemeral: true
      });
    }

    if (name === "pause") {
      state.player.pause();
      return interaction.reply("⏸️ تم إيقاف الموسيقى مؤقتاً.");
    }

    if (name === "resume") {
      state.player.unpause();
      return interaction.reply("▶️ تم استئناف الموسيقى.");
    }

    if (name === "skip") {
      state.player.stop();
      return interaction.reply("⏭️ تم تخطي المقطع.");
    }

    if (name === "stop") {
      state.queue = [];
      state.player.stop();
      return interaction.reply("⏹️ تم إيقاف الموسيقى وإفراغ القائمة.");
    }

    if (name === "queue") {
      const songs = state.queue
        .map((song, index) => `${index + 1}. ${song.title}`)
        .join("\n");

      return interaction.reply(
        `🎶 **الأغنية الحالية:** ${state.current?.title || "لا يوجد"}\n\n` +
        `**القائمة:**\n${songs || "القائمة فارغة."}`
      );
    }

    if (name === "volume") {
      const amount = interaction.options.getInteger("amount");

      state.volume = amount / 100;

      if (state.resource?.volume) {
        state.resource.volume.setVolume(state.volume);
      }

      return interaction.reply(`🔊 تم ضبط الصوت على ${amount}%.`);
    }

    if (name === "leave") {
      state.queue = [];
      state.player.stop();
      state.connection.destroy();
      musicStates.delete(interaction.guildId);

      return interaction.reply("👋 غادرت الروم الصوتي.");
    }

  } catch (error) {
    console.error("M7 Music command error:", error);

    const response = {
      content: "❌ حدث خطأ في نظام الموسيقى.",
      ephemeral: true
    };

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(response).catch(() => {});
    } else {
      await interaction.reply(response).catch(() => {});
    }
  }
});

 // ===============================
 // M7 - WELCOME & LOGS
 // ===============================

const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID;
const LOG_CHANNEL_ID = process.env.LOG_CHANNEL_ID;

async function sendM7Log(guild, embed) {
  if (!LOG_CHANNEL_ID) return;

  const channel = await guild.channels
    .fetch(LOG_CHANNEL_ID)
    .catch(() => null);

  if (channel && channel.isTextBased()) {
    await channel.send({ embeds: [embed] }).catch(console.error);
  }
}

// ترحيب الأعضاء الجدد
client.on("guildMemberAdd", async member => {
  if (!WELCOME_CHANNEL_ID) return;

  const channel = await member.guild.channels
    .fetch(WELCOME_CHANNEL_ID)
    .catch(() => null);

  if (!channel || !channel.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle("👋 Welcome to M7")
    .setDescription(
      `أهلاً وسهلاً ${member}!\n\nنورت سيرفر M7 ❤️`
    )
    .setThumbnail(member.user.displayAvatarURL())
    .setTimestamp();

  await channel.send({ embeds: [embed] }).catch(console.error);
});

// تسجيل حذف الرسائل
client.on("messageDelete", async message => {
  if (!message.guild) return;

  const embed = new EmbedBuilder()
    .setColor(0xE74C3C)
    .setTitle("🗑️ Message Deleted")
    .setDescription(
      `**العضو:** ${message.author || "غير معروف"}\n` +
      `**القناة:** ${message.channel}\n` +
      `**المحتوى:** ${message.content || "غير متوفر"}`
    )
    .setTimestamp();

  await sendM7Log(message.guild, embed);
});

// تسجيل حظر الأعضاء
client.on("guildBanAdd", async ban => {
  const embed = new EmbedBuilder()
    .setColor(0xFF0000)
    .setTitle("🔨 Member Banned")
    .setDescription(`تم حظر العضو: ${ban.user.tag}`)
    .setTimestamp();

  await sendM7Log(ban.guild, embed);
});

// تشغيل البوت
client.login(TOKEN).catch(error => {
  console.error("M7 Login Error:", error);
});
