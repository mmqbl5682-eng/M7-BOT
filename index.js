
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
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

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID || "1545516834504048744";
const STAFF_ROLE_ID = process.env.STAFF_ROLE_ID || null;

let LOG_CHANNEL_ID = process.env.LOG_CHANNEL_ID || null;
let WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || null;
let AUTO_ROLE_ID = process.env.AUTO_ROLE_ID || null;
let protectionEnabled = true;

if (!TOKEN || !CLIENT_ID) {
  throw new Error("Missing DISCORD_TOKEN or CLIENT_ID environment variable.");
}

const P = PermissionFlagsBits;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent
  ]
});

const rest = new REST({ version: "10" }).setToken(TOKEN);

const musicQueues = new Map();
const giveaways = new Map();
const endedGiveaways = new Map();
const spamTracker = new Map();

const commands = [
  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("فحص سرعة البوت"),

  new SlashCommandBuilder()
    .setName("help")
    .setDescription("عرض أوامر M7"),

  new SlashCommandBuilder()
    .setName("ban")
    .setDescription("حظر عضو")
    .setDefaultMemberPermissions(P.BanMembers)
    .addUserOption(o =>
      o.setName("member").setDescription("العضو").setRequired(true))
    .addStringOption(o =>
      o.setName("reason").setDescription("السبب")),

  new SlashCommandBuilder()
    .setName("kick")
    .setDescription("طرد عضو")
    .setDefaultMemberPermissions(P.KickMembers)
    .addUserOption(o =>
      o.setName("member").setDescription("العضو").setRequired(true))
    .addStringOption(o =>
      o.setName("reason").setDescription("السبب")),

  new SlashCommandBuilder()
    .setName("timeout")
    .setDescription("إسكات عضو")
    .setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(o =>
      o.setName("member").setDescription("العضو").setRequired(true))
    .addIntegerOption(o =>
      o.setName("minutes").setDescription("المدة بالدقائق")
        .setMinValue(1).setMaxValue(40320).setRequired(true)),

  new SlashCommandBuilder()
    .setName("untimeout")
    .setDescription("فك إسكات عضو")
    .setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(o =>
      o.setName("member").setDescription("العضو").setRequired(true)),

  new SlashCommandBuilder()
    .setName("clear")
    .setDescription("حذف رسائل")
    .setDefaultMemberPermissions(P.ManageMessages)
    .addIntegerOption(o =>
      o.setName("amount").setDescription("العدد")
        .setMinValue(1).setMaxValue(100).setRequired(true)),

  new SlashCommandBuilder()
    .setName("lock")
    .setDescription("قفل القناة")
    .setDefaultMemberPermissions(P.ManageChannels),

  new SlashCommandBuilder()
    .setName("unlock")
    .setDescription("فتح القناة")
    .setDefaultMemberPermissions(P.ManageChannels),

  new SlashCommandBuilder()
    .setName("ticket-panel")
    .setDescription("إنشاء لوحة التذاكر")
    .setDefaultMemberPermissions(P.ManageChannels),

  new SlashCommandBuilder()
    .setName("close-ticket")
    .setDescription("إغلاق التذكرة"),

  new SlashCommandBuilder()
    .setName("giveaway")
    .setDescription("إنشاء سحب")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addStringOption(o =>
      o.setName("prize").setDescription("الجائزة").setRequired(true))
    .addIntegerOption(o =>
      o.setName("minutes").setDescription("المدة بالدقائق")
        .setMinValue(1).setMaxValue(10080).setRequired(true))
    .addIntegerOption(o =>
      o.setName("winners").setDescription("عدد الفائزين")
        .setMinValue(1).setMaxValue(20).setRequired(true)),

  new SlashCommandBuilder()
    .setName("reroll")
    .setDescription("إعادة سحب فائز")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addStringOption(o =>
      o.setName("message_id").setDescription("رقم رسالة السحب").setRequired(true)),

  new SlashCommandBuilder()
    .setName("play")
    .setDescription("تشغيل أغنية من يوتيوب")
    .addStringOption(o =>
      o.setName("song").setDescription("اسم الأغنية أو رابط يوتيوب").setRequired(true)),

  ...["pause", "resume", "skip", "stop", "queue", "leave"].map(n =>
    new SlashCommandBuilder()
      .setName(n)
      .setDescription(`أمر موسيقى: ${n}`)
  ),

  new SlashCommandBuilder()
    .setName("volume")
    .setDescription("تغيير مستوى الصوت")
    .addIntegerOption(o =>
      o.setName("amount").setDescription("من 1 إلى 100")
        .setMinValue(1).setMaxValue(100).setRequired(true)),

  new SlashCommandBuilder()
    .setName("set-welcome")
    .setDescription("تحديد قناة الترحيب")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addChannelOption(o =>
      o.setName("channel").setDescription("القناة")
        .addChannelTypes(ChannelType.GuildText).setRequired(true)),

  new SlashCommandBuilder()
    .setName("set-logs")
    .setDescription("تحديد قناة السجلات")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addChannelOption(o =>
      o.setName("channel").setDescription("القناة")
        .addChannelTypes(ChannelType.GuildText).setRequired(true)),

  new SlashCommandBuilder()
    .setName("set-autorole")
    .setDescription("تحديد رتبة تلقائية")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addRoleOption(o =>
      o.setName("role").setDescription("الرتبة").setRequired(true)),

  new SlashCommandBuilder()
    .setName("protection")
    .setDescription("تشغيل أو إيقاف الحماية")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addBooleanOption(o =>
      o.setName("enabled").setDescription("تفعيل الحماية").setRequired(true))
].map(c => c.toJSON());

// ================= LOGGING =================

async function sendLog(guild, text) {
  if (!LOG_CHANNEL_ID) return;

  const channel = await guild.channels.fetch(LOG_CHANNEL_ID).catch(() => null);

  if (channel?.isTextBased()) {
    await channel.send(text).catch(() => {});
  }
}

// ================= MUSIC =================

async function getSong(input) {
  try {
    console.log("M7: Checking song input:", input);

    if (/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(input)) {
      return {
        url: input,
        title: "رابط يوتيوب"
      };
    }

    const results = await play.search(input, { limit: 1 });

    if (!results || results.length === 0) {
      console.log("M7: No search results found.");
      return null;
    }

    return {
      url: results[0].url,
      title: results[0].title || "أغنية"
    };
  } catch (error) {
    console.error("M7 GET SONG ERROR:", error);
    return null;
  }
}

  const state = musicQueues.get(guildId);

  if (!state || state.starting || state.songs.length === 0) return;

  state.starting = true;

  try {
    const song = state.songs[0];

    const source = await play.stream(song.url, {
      discordPlayerCompatibility: true
    });

    const resource = createAudioResource(source.stream, {
      inputType: source.type,
      inlineVolume: true
    });

    resource.volume.setVolume(state.volume);

    state.resource = resource;
    state.player.play(resource);

    await state.textChannel.send(
      `🎵 الآن يتم تشغيل: **${song.title}**`
    );
  } catch (error) {
    console.error("Music stream error:", error);

    await state.textChannel.send(
      "❌ تعذر تشغيل هذا المقطع. جرّب رابطًا أو أغنية أخرى."
    ).catch(() => {});

    state.songs.shift();
    state.resource = null;
    state.starting = false;

    if (state.songs.length) {
      return startNext(guildId);
    }

    return;
  }

  state.starting = false;
}

function createMusicState(guild, voiceChannel, textChannel) {
  const player = createAudioPlayer();

  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: true
  });

  const state = {
    guildId: guild.id,
    voiceChannel,
    textChannel,
    player,
    connection,
    songs: [],
    resource: null,
    volume: 0.5,
    starting: false
  };

  musicQueues.set(guild.id, state);

  connection.subscribe(player);

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5000)
      ]);
    } catch {
      connection.destroy();
      musicQueues.delete(guild.id);
    }
  });

  player.on(AudioPlayerStatus.Idle, () => {
    if (state.songs.length) {
      state.songs.shift();
    }

    state.resource = null;

    if (state.songs.length) {
      startNext(guild.id);
    }
  });

  player.on("error", error => {
    console.error("Audio player error:", error);

    if (state.songs.length) {
      state.songs.shift();
    }

    state.resource = null;
    startNext(guild.id);
  });

  return state;
}

// ================= GIVEAWAYS =================

async function endGiveaway(messageId) {
  const data = giveaways.get(messageId);

  if (!data) return;

  try {
    const channel = await client.channels.fetch(data.channelId);
    const message = await channel.messages.fetch(messageId);

    const reaction = message.reactions.cache.get("🎉");

    const users = reaction
      ? await reaction.users.fetch()
      : new Map();

    const pool = [...users.filter(u => !u.bot).values()];
    const winners = [];

    while (winners.length < data.winners && pool.length) {
      const index = Math.floor(Math.random() * pool.length);
      winners.push(pool.splice(index, 1)[0]);
    }

    endedGiveaways.set(messageId, data);
    giveaways.delete(messageId);

    await channel.send(
      winners.length
        ? `🎉 الفائزون: ${winners.map(u => `<@${u.id}>`).join(" ")}\nالجائزة: **${data.prize}**`
        : "انتهى السحب ولم يوجد مشاركون."
    );
  } catch (error) {
    console.error("Giveaway end error:", error);
  }
    }

// ================= READY =================

client.once("ready", () => {
  console.log(`M7 ONLINE: ${client.user.tag}`);
});

client.on("error", error => {
  console.error("Discord client error:", error);
});

// ================= MEMBERS =================

client.on("guildMemberAdd", async member => {
  if (AUTO_ROLE_ID) {
    const role = await member.guild.roles.fetch(AUTO_ROLE_ID).catch(() => null);

    if (role) {
      await member.roles.add(role).catch(console.error);
    }
  }

  if (WELCOME_CHANNEL_ID) {
    const channel = await member.guild.channels.fetch(WELCOME_CHANNEL_ID).catch(() => null);

    if (channel?.isTextBased()) {
      await channel.send(
        `👋 أهلاً ${member} في **${member.guild.name}**!`
      ).catch(() => {});
    }
  }

  await sendLog(
    member.guild,
    `📥 دخل ${member.user.tag} إلى السيرفر.`
  );
});

client.on("guildMemberRemove", member => {
  sendLog(
    member.guild,
    `📤 غادر ${member.user.tag} السيرفر.`
  );
});

// ================= PROTECTION =================

client.on("messageCreate", async message => {
  if (!protectionEnabled || !message.guild || message.author.bot || !message.member) {
    return;
  }

  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();

  const recent = (spamTracker.get(key) || [])
    .filter(t => now - t < 7000);

  recent.push(now);
  spamTracker.set(key, recent);

  if (
    recent.length >= 6 &&
    !message.member.permissions.has(P.ManageMessages)
  ) {
    await message.member.timeout(
      60000,
      "M7 anti-spam"
    ).catch(() => {});

    await message.channel.send(
      `⚠️ تم إسكات ${message.author} دقيقة بسبب الرسائل المتكررة.`
    ).catch(() => {});

    spamTracker.delete(key);
    return;
  }

  const invite =
    /(discord\.gg\/|discord(?:app)?\.com\/invite\/)/i.test(message.content);

  if (
    invite &&
    !message.member.permissions.has(P.ManageMessages)
  ) {
    await message.delete().catch(() => {});
  }
});

// ================= PERMISSIONS =================

async function requirePermission(interaction, permission) {
  if (!interaction.memberPermissions?.has(permission)) {
    await interaction.reply({
      content: "❌ لا تملك الصلاحية المطلوبة.",
      ephemeral: true
    });

    return false;
  }

  return true;
}

// ================= INTERACTIONS =================

client.on("interactionCreate", async interaction => {
  try {
    // أزرار التذاكر
    if (interaction.isButton()) {
      if (interaction.customId === "open_ticket") {
        const existing = interaction.guild.channels.cache.find(
          c => c.topic === `ticket-owner:${interaction.user.id}`
        );

        if (existing) {
          return interaction.reply({
            content: `لديك تذكرة مفتوحة: ${existing}`,
            ephemeral: true
          });
        }

        const overwrites = [
          {
            id: interaction.guild.roles.everyone.id,
            deny: [P.ViewChannel]
          },
          {
            id: interaction.user.id,
            allow: [
              P.ViewChannel,
              P.SendMessages,
              P.ReadMessageHistory
            ]
          },
          {
            id: client.user.id,
            allow: [
              P.ViewChannel,
              P.SendMessages,
              P.ReadMessageHistory,
              P.ManageChannels
            ]
          }
        ];

        if (STAFF_ROLE_ID) {
          overwrites.push({
            id: STAFF_ROLE_ID,
            allow: [
              P.ViewChannel,
              P.SendMessages,
              P.ReadMessageHistory
            ]
          });
        }

        const channel = await interaction.guild.channels.create({
          name: `ticket-${interaction.user.username}`
            .toLowerCase()
            .replace(/[^a-z0-9-]/g, "")
            .slice(0, 85) || `ticket-${interaction.user.id}`,
          type: ChannelType.GuildText,
          topic: `ticket-owner:${interaction.user.id}`,
          permissionOverwrites: overwrites
        });

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("close_ticket")
            .setLabel("إغلاق التذكرة")
            .setStyle(ButtonStyle.Danger)
        );

        await channel.send({
          content: `أهلاً ${interaction.user}، اكتب طلبك هنا.`,
          components: [row]
        });

        return interaction.reply({
          content: `✅ تم فتح التذكرة: ${channel}`,
          ephemeral: true
        });
      }

      if (interaction.customId === "close_ticket") {
        const ownerId = interaction.channel.topic?.replace(
          "ticket-owner:",
          ""
        );

        const allowed =
          ownerId === interaction.user.id ||
          interaction.memberPermissions?.has(P.ManageChannels);

        if (!allowed) {
          return interaction.reply({
            content: "❌ لا يمكنك إغلاق هذه التذكرة.",
            ephemeral: true
          });
        }

        await interaction.reply(
          "🔒 سيتم حذف التذكرة بعد 5 ثوانٍ."
        );

        setTimeout(() => {
          interaction.channel.delete().catch(() => {});
        }, 5000);

        return;
      }
    }

    if (!interaction.isChatInputCommand()) return;

    const name = interaction.commandName;
    const guild = interaction.guild;
    const guildId = interaction.guildId;

    if (name === "ping") {
      return interaction.reply(`🏓 ${client.ws.ping}ms`);
    }

    if (name === "help") {
      const embed = new EmbedBuilder()
        .setTitle("M7 | الأوامر")
        .setColor(0x5865F2)
        .setDescription(
          "**الإدارة:** `/ban` `/kick` `/timeout` `/untimeout` `/clear` `/lock` `/unlock`\n" +
          "**التذاكر:** `/ticket-panel` `/close-ticket`\n" +
          "**السحب:** `/giveaway` `/reroll`\n" +
          "**الموسيقى:** `/play` `/pause` `/resume` `/skip` `/stop` `/queue` `/volume` `/leave`\n" +
          "**الإعدادات:** `/set-welcome` `/set-logs` `/set-autorole` `/protection`"
        );

      return interaction.reply({ embeds: [embed] });
    }

    // إعدادات السيرفر
    if (name === "set-welcome") {
      if (!await requirePermission(interaction, P.ManageGuild)) return;

      WELCOME_CHANNEL_ID = interaction.options.getChannel("channel").id;

      return interaction.reply(
        "✅ تم تحديد قناة الترحيب. الإعداد مؤقت ويُعاد ضبطه عند إعادة تشغيل البوت."
      );
    }

    if (name === "set-logs") {
      if (!await requirePermission(interaction, P.ManageGuild)) return;

      LOG_CHANNEL_ID = interaction.options.getChannel("channel").id;

      return interaction.reply(
        "✅ تم تحديد قناة السجلات. الإعداد مؤقت ويُعاد ضبطه عند إعادة تشغيل البوت."
      );
    }

    if (name === "set-autorole") {
      if (!await requirePermission(interaction, P.ManageGuild)) return;

      AUTO_ROLE_ID = interaction.options.getRole("role").id;

      return interaction.reply(
        "✅ تم تحديد الرتبة التلقائية. الإعداد مؤقت ويُعاد ضبطه عند إعادة تشغيل البوت."
      );
    }

    if (name === "protection") {
      if (!await requirePermission(interaction, P.ManageGuild)) return;

      protectionEnabled = interaction.options.getBoolean("enabled");

      return interaction.reply(
        protectionEnabled
          ? "🛡️ تم تشغيل الحماية."
          : "⚠️ تم إيقاف الحماية."
      );
    }

    // لوحة التذاكر
    if (name === "ticket-panel") {
      if (!await requirePermission(interaction, P.ManageChannels)) return;

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("open_ticket")
          .setLabel("فتح تذكرة")
          .setEmoji("🎫")
          .setStyle(ButtonStyle.Success)
      );

      await interaction.channel.send({
        embeds: [
          new EmbedBuilder()
            .setTitle("🎫 الدعم الفني")
            .setDescription("اضغط الزر لفتح تذكرة مع الإدارة.")
            .setColor(0x5865F2)
        ],
        components: [row]
      });

      return interaction.reply({
        content: "✅ تم إنشاء لوحة التذاكر.",
        ephemeral: true
      });
    }

    if (name === "close-ticket") {
      const ownerId = interaction.channel.topic?.replace(
        "ticket-owner:",
        ""
      );

      if (
        ownerId !== interaction.user.id &&
        !interaction.memberPermissions?.has(P.ManageChannels)
      ) {
        return interaction.reply({
          content: "❌ لا يمكنك إغلاق هذه التذكرة.",
          ephemeral: true
        });
      }

      await interaction.reply(
        "🔒 سيتم حذف التذكرة بعد 5 ثوانٍ."
      );

      setTimeout(() => {
        interaction.channel.delete().catch(() => {});
      }, 5000);

      return;
    }

    // السحوبات
    if (name === "giveaway") {
      if (!await requirePermission(interaction, P.ManageGuild)) return;

      const prize = interaction.options.getString("prize");
      const minutes = interaction.options.getInteger("minutes");
      const winnersCount = interaction.options.getInteger("winners");

      const msg = await interaction.channel.send({
        embeds: [
          new EmbedBuilder()
            .setTitle("🎉 سحب M7")
            .setDescription(
              `الجائزة: **${prize}**\n` +
              `الفائزون: **${winnersCount}**\n` +
              `المدة: **${minutes} دقيقة**\n\n` +
              "اضغط 🎉 للمشاركة."
            )
            .setColor(0xF1C40F)
        ]
      });

      await msg.react("🎉");

      giveaways.set(msg.id, {
        channelId: interaction.channelId,
        prize,
        winners: winnersCount
      });

      setTimeout(
        () => endGiveaway(msg.id),
        minutes * 60000
      );

      return interaction.reply({
        content: "✅ تم إنشاء السحب.",
        ephemeral: true
      });
    }

    if (name === "reroll") {
      if (!await requirePermission(interaction, P.ManageGuild)) return;

      const id = interaction.options.getString("message_id");
      const data = endedGiveaways.get(id);

      if (!data) {
        return interaction.reply({
          content: "❌ السحب غير موجود في ذاكرة التشغيل الحالية.",
          ephemeral: true
        });
      }

      const channel = await client.channels.fetch(data.channelId);
      const msg = await channel.messages.fetch(id);
      const reaction = msg.reactions.cache.get("🎉");

      const users = reaction
        ? await reaction.users.fetch()
        : new Map();

      const pool = [...users.filter(u => !u.bot).values()];

      if (!pool.length) {
        return interaction.reply({
          content: "لا يوجد مشاركون.",
          ephemeral: true
        });
      }

      const winner = pool[Math.floor(Math.random() * pool.length)];

      return interaction.reply(`🎉 الفائز الجديد: ${winner}`);
    }

    // ================= MUSIC COMMANDS =================

    if (
      ["play", "pause", "resume", "skip", "stop", "queue", "volume", "leave"]
        .includes(name)
    ) {
      const state = musicQueues.get(guildId);

      if (name === "play") {
        const member = await guild.members.fetch(interaction.user.id);
        const voice = member.voice.channel;

        if (!voice) {
          return interaction.reply({
            content: "❌ ادخل روم صوتي أولاً.",
            ephemeral: true
          });
        }

        if (state && state.voiceChannel.id !== voice.id) {
          return interaction.reply({
            content: "❌ البوت مشغول في روم صوتي آخر.",
            ephemeral: true
          });
        }

        await interaction.deferReply();

        let current = state;

        if (!current) {
          current = createMusicState(
            guild,
            voice,
            interaction.channel
          );

          try {
            await entersState(
              current.connection,
              VoiceConnectionStatus.Ready,
              20000
            );
          } catch (error) {
            console.error("Voice connection error:", error);

            current.connection.destroy();
            musicQueues.delete(guildId);

            return interaction.editReply(
              "❌ تعذر الاتصال بالروم الصوتي. تحقق من صلاحيات Connect وSpeak."
            );
          }
        }

        const song = await getSong(
          interaction.options.getString("song")
        );

        if (!song) {
          return interaction.editReply(
            "❌ لم أجد الأغنية أو تعذر قراءة الرابط."
          );
        }

        current.songs.push(song);

        await interaction.editReply(
          `✅ أُضيفت إلى القائمة: **${song.title}**`
        );

        if (
          current.songs.length === 1 &&
          current.player.state.status !== AudioPlayerStatus.Playing
        ) {
          await startNext(guildId);
        }

        return;
      }

      if (!state) {
        return interaction.reply({
          content: "❌ لا توجد قائمة تشغيل حالياً.",
          ephemeral: true
        });
      }

      if (name === "pause") {
        if (state.player.pause()) {
          return interaction.reply("⏸️ تم إيقاف الأغنية مؤقتاً.");
        }

        return interaction.reply({
          content: "لا توجد أغنية تعمل حالياً.",
          ephemeral: true
        });
      }

      if (name === "resume") {
        if (state.player.unpause()) {
          return interaction.reply("▶️ تم استكمال الأغنية.");
        }

        return interaction.reply({
          content: "لا توجد أغنية متوقفة مؤقتاً.",
          ephemeral: true
        });
      }

      if (name === "skip") {
        if (!state.songs.length) {
          return interaction.reply({
            content: "القائمة فارغة.",
            ephemeral: true
          });
        }

        state.player.stop(true);

        return interaction.reply("⏭️ تم تخطي الأغنية.");
      }

      if (name === "stop") {
        state.songs = [];
        state.player.stop(true);
        state.resource = null;

        return interaction.reply(
          "⏹️ تم إيقاف التشغيل ومسح القائمة."
        );
      }

      if (name === "queue") {
        const list = state.songs
          .slice(0, 15)
          .map((s, i) => `${i + 1}. ${s.title}`)
          .join("\n");

        return interaction.reply(
          list ? `🎶 **قائمة التشغيل:**\n${list}` : "القائمة فارغة."
        );
      }

      if (name === "volume") {
        const amount = interaction.options.getInteger("amount");

        state.volume = amount / 100;

        if (state.resource?.volume) {
          state.resource.volume.setVolume(state.volume);
        }

        return interaction.reply(
          `🔊 تم ضبط الصوت على ${amount}%.`
        );
      }

      if (name === "leave") {
        state.songs = [];
        state.player.stop(true);
        state.connection.destroy();
        musicQueues.delete(guildId);

        return interaction.reply("👋 غادرت الروم الصوتي.");
      }
    }

    // ================= MODERATION =================

    const permissionMap = {
      ban: P.BanMembers,
      kick: P.KickMembers,
      timeout: P.ModerateMembers,
      untimeout: P.ModerateMembers,
      clear: P.ManageMessages,
      lock: P.ManageChannels,
      unlock: P.ManageChannels
    };

    if (
      permissionMap[name] &&
      !await requirePermission(interaction, permissionMap[name])
    ) {
      return;
    }

    if (["ban", "kick", "timeout", "untimeout"].includes(name)) {
      const user = interaction.options.getUser("member");

      const member = await guild.members.fetch(user.id).catch(() => null);

      if (!member) {
        return interaction.reply({
          content: "❌ العضو غير موجود.",
          ephemeral: true
        });
      }

      if (
        member.id === interaction.user.id ||
        member.id === client.user.id
      ) {
        return interaction.reply({
          content: "❌ لا يمكنك اختيار نفسك أو البوت.",
          ephemeral: true
        });
      }

      if (name === "ban") {
        if (!member.bannable) {
          return interaction.reply({
            content: "❌ لا أستطيع حظر هذا العضو بسبب ترتيب الرتب.",
            ephemeral: true
          });
        }

        await member.ban({
          reason: interaction.options.getString("reason") || "M7 moderation"
        });

        return interaction.reply(`🔨 تم حظر ${user.tag}.`);
      }

      if (name === "kick") {
        if (!member.kickable) {
          return interaction.reply({
            content: "❌ لا أستطيع طرد هذا العضو بسبب ترتيب الرتب.",
            ephemeral: true
          });
        }

        await member.kick(
          interaction.options.getString("reason") || "M7 moderation"
        );

        return interaction.reply(`👢 تم طرد ${user.tag}.`);
      }

      if (name === "timeout") {
        if (!member.moderatable) {
          return interaction.reply({
            content: "❌ لا أستطيع إسكات هذا العضو.",
            ephemeral: true
          });
        }

        await member.timeout(
          interaction.options.getInteger("minutes") * 60000,
          "M7 moderation"
        );

        return interaction.reply(`🔇 تم إسكات ${user.tag}.`);
      }

      if (name === "untimeout") {
        if (!member.moderatable) {
          return interaction.reply({
            content: "❌ لا أستطيع تعديل هذا العضو.",
            ephemeral: true
          });
        }

        await member.timeout(null, "M7 untimeout");

        return interaction.reply(`🔊 تم فك الإسكات عن ${user.tag}.`);
      }
    }

    if (name === "clear") {
      const amount = interaction.options.getInteger("amount");

      const deleted = await interaction.channel.bulkDelete(
        amount,
        true
      );

      return interaction.reply({
        content: `🧹 تم حذف ${deleted.size} رسالة.`,
        ephemeral: true
      });
    }

    if (name === "lock" || name === "unlock") {
      const everyone = guild.roles.everyone;

      await interaction.channel.permissionOverwrites.edit(
        everyone,
        {
          SendMessages: name === "unlock" ? null : false
        }
      );

      return interaction.reply(
        name === "lock"
          ? "🔒 تم قفل القناة."
          : "🔓 تم فتح القناة."
      );
    }

    return interaction.reply({
      content: "❌ أمر غير معروف.",
      ephemeral: true
    });

  } catch (error) {
    console.error("Interaction error:", error);

    const message =
      "❌ حدث خطأ أثناء تنفيذ الأمر. راجع سجلات الاستضافة.";

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({
        content: message,
        ephemeral: true
      }).catch(() => {});
    } else {
      await interaction.reply({
        content: message,
        ephemeral: true
      }).catch(() => {});
    }
  }
});

process.on("unhandledRejection", error => {
  console.error("Unhandled rejection:", error);
});

process.on("uncaughtException", error => {
  console.error("Uncaught exception:", error);
});

// ================= START BOT =================

(async () => {
  try {
    console.log("Registering M7 slash commands...");

    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      { body: commands }
    );

    console.log("M7 commands registered.");

    await client.login(TOKEN);

  } catch (error) {
    console.error("Startup error:", error);
    process.exitCode = 1;
  }
})();
          
