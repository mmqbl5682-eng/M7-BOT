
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

const TOKEN =
  process.env.DISCORD_TOKEN ||
  process.env.DISCORD_BOT_TOKEN ||
  process.env.BOT_TOKEN ||
  process.env.TOKEN;

const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = "1545516834504048744";

const STAFF_ROLE_ID = process.env.STAFF_ROLE_ID || null;
let LOG_CHANNEL_ID = process.env.LOG_CHANNEL_ID || null;
let WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || null;
let AUTO_ROLE_ID = process.env.AUTO_ROLE_ID || null;
if (!TOKEN || !CLIENT_ID) {
  throw new Error("Missing bot credentials");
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
const recentMessages = new Map();

const commands = [
  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("فحص سرعة البوت"),

  new SlashCommandBuilder()
    .setName("help")
    .setDescription("قائمة أوامر M7"),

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
      o.setName("member").setDescription("العضو").setRequired(true)),

  new SlashCommandBuilder()
    .setName("timeout")
    .setDescription("إسكات عضو")
    .setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(o =>
      o.setName("member").setDescription("العضو").setRequired(true))
    .addIntegerOption(o =>
      o.setName("minutes").setDescription("الدقائق").setMinValue(1).setMaxValue(40320).setRequired(true)),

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
      o.setName("amount").setDescription("العدد").setMinValue(1).setMaxValue(100).setRequired(true)),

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
    .setDescription("لوحة التذاكر")
    .setDefaultMemberPermissions(P.ManageChannels),

  new SlashCommandBuilder()
    .setName("close-ticket")
    .setDescription("إغلاق التذكرة"),

  new SlashCommandBuilder()
    .setName("giveaway")
    .setDescription("إنشاء قيف أوي")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addStringOption(o =>
      o.setName("prize").setDescription("الجائزة").setRequired(true))
    .addIntegerOption(o =>
      o.setName("minutes").setDescription("الدقائق").setMinValue(1).setMaxValue(10080).setRequired(true))
    .addIntegerOption(o =>
      o.setName("winners").setDescription("الفائزون").setMinValue(1).setMaxValue(20).setRequired(true)),

  new SlashCommandBuilder()
    .setName("reroll")
    .setDescription("إعادة سحب")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addStringOption(o =>
      o.setName("message_id").setDescription("رقم رسالة القيف أوي").setRequired(true)),

  new SlashCommandBuilder()
    .setName("play")
    .setDescription("تشغيل أغنية")
    .addStringOption(o =>
      o.setName("song").setDescription("اسم الأغنية أو الرابط").setRequired(true)),

  ...["pause", "resume", "skip", "stop", "queue", "leave"].map(name =>
    new SlashCommandBuilder().setName(name).setDescription(`أمر موسيقى ${name}`)
  ),

  new SlashCommandBuilder()
    .setName("volume")
    .setDescription("مستوى الصوت")
    .addIntegerOption(o =>
      o.setName("amount").setDescription("من 1 إلى 100").setMinValue(1).setMaxValue(100).setRequired(true)),

  new SlashCommandBuilder()
    .setName("set-welcome")
    .setDescription("تحديد قناة الترحيب")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addChannelOption(o =>
      o.setName("channel").setDescription("القناة").addChannelTypes(ChannelType.GuildText).setRequired(true)),

  new SlashCommandBuilder()
    .setName("set-logs")
    .setDescription("تحديد قناة السجلات")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addChannelOption(o =>
      o.setName("channel").setDescription("القناة").addChannelTypes(ChannelType.GuildText).setRequired(true)),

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
      o.setName("enabled").setDescription("تشغيل الحماية").setRequired(true))
].map(command => command.toJSON());

// ================= MUSIC SYSTEM =================

async function getSong(input) {
  try {
    if (/^https?:\/\//i.test(input)) {
      const info = await play.video_basic_info(input);
      return {
        url: input,
        title: info.video_details.title || input
      };
    }

    const results = await play.search(input, { limit: 1 });

    if (!results.length) return null;

    return {
      url: results[0].url,
      title: results[0].title
    };
  } catch (error) {
    console.error("Song search error:", error);
    return null;
  }
}

async function playNext(guildId) {
  const state = musicQueues.get(guildId);

  if (!state || !state.songs.length) return;

  const song = state.songs[0];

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
    state.player.play(resource);

    await state.textChannel.send(
      `🎵 الآن يتم تشغيل: **${song.title}**`
    );
  } catch (error) {
    console.error("Music playback error:", error);

    state.songs.shift();
    state.resource = null;

    if (state.songs.length) {
      await playNext(guildId);
    }
  }
}

// ================= LOGGING =================

async function sendLog(guild, message) {
  if (!LOG_CHANNEL_ID) return;

  const channel = guild.channels.cache.get(LOG_CHANNEL_ID);
  if (!channel || !channel.isTextBased()) return;

  await channel.send(message).catch(() => {});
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

    const pool = [...users.filter(user => !user.bot).values()];
    const winners = [];

    while (winners.length < data.winners && pool.length) {
      const index = Math.floor(Math.random() * pool.length);
      winners.push(pool.splice(index, 1)[0]);
    }

    endedGiveaways.set(messageId, data);
    giveaways.delete(messageId);

    await channel.send(
      winners.length
        ? `🎉 الفائزون: ${winners.map(user => `<@${user.id}>`).join(" ")}\nالجائزة: **${data.prize}**`
        : "انتهى القيف أوي ولم يوجد مشاركون."
    );
  } catch (error) {
    console.error("Giveaway error:", error);
  }
}

// ================= READY =================

client.once("ready", () => {
  console.log("==============================");
  console.log(`M7 ONLINE: ${client.user.tag}`);
  console.log("==============================");
});

client.on("error", error => {
  console.error("Discord client error:", error);
});

// ================= MEMBER EVENTS =================

client.on("guildMemberAdd", async member => {
  if (AUTO_ROLE_ID) {
    const role = member.guild.roles.cache.get(AUTO_ROLE_ID);
    if (role) {
      await member.roles.add(role).catch(console.error);
    }
  }

  if (WELCOME_CHANNEL_ID) {
    const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);

    if (channel && channel.isTextBased()) {
      await channel.send(
        `👋 أهلاً وسهلاً ${member} في **${member.guild.name}**!`
      ).catch(() => {});
    }
  }

  await sendLog(
    member.guild,
    `📥 دخل العضو ${member.user.tag} إلى السيرفر.`
  );
});

client.on("guildMemberRemove", async member => {
  await sendLog(
    member.guild,
    `📤 غادر العضو ${member.user.tag} السيرفر.`
  );
});

client.on("messageDelete", async message => {
  if (!message.guild || message.author?.bot) return;

  await sendLog(
    message.guild,
    `🗑️ حذف رسالة من ${message.author?.tag || "عضو مجهول"} في ${message.channel}.`
  );
});

client.on("messageUpdate", async (oldMessage, newMessage) => {
  if (!newMessage.guild || newMessage.author?.bot) return;
  if (oldMessage.content === newMessage.content) return;

  await sendLog(
    newMessage.guild,
    `✏️ تعديل رسالة بواسطة ${newMessage.author?.tag || "عضو"} في ${newMessage.channel}.`
  );
});

// ================= ANTI SPAM =================

let protectionEnabled = true;

client.on("messageCreate", async message => {
  if (!message.guild || message.author.bot) return;
  if (!protectionEnabled) return;

  const now = Date.now();
  const key = `${message.guild.id}:${message.author.id}`;

  const previous = spamTracker.get(key) || [];
  const recent = previous.filter(time => now - time < 7000);

  recent.push(now);
  spamTracker.set(key, recent);

  if (
    recent.length >= 6 &&
    !message.member.permissions.has(P.ManageMessages)
  ) {
    await message.member.timeout(
      60000,
      "M7 Anti-Spam"
    ).catch(() => {});

    await message.channel.send(
      `⚠️ تم إسكات ${message.author} لمدة دقيقة بسبب السبام.`
    ).catch(() => {});

    spamTracker.delete(key);
    return;
  }

  const suspiciousLink =
    /(discord\.gg\/|discordapp\.com\/invite\/)/i.test(message.content);

  if (
    suspiciousLink &&
    !message.member.permissions.has(P.ManageMessages)
  ) {
    await message.delete().catch(() => {});

    await message.channel.send(
      `⚠️ ${message.author} الروابط ممنوعة هنا.`
    ).then(msg => {
      setTimeout(() => msg.delete().catch(() => {}), 5000);
    }).catch(() => {});
  }
});

// ================= INTERACTIONS =================

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isButton()) {

      if (interaction.customId === "open_ticket") {
        const existing = interaction.guild.channels.cache.find(
          channel => channel.topic === `ticket-owner:${interaction.user.id}`
        );

        if (existing) {
          return interaction.reply({
            content: `لديك تذكرة مفتوحة: ${existing}`,
            ephemeral: true
          });
        }

        const permissions = [
          {
            id: interaction.guild.roles.everyone.id,
            deny: [P.ViewChannel]
          },
          {
            id: interaction.user.id,
            allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory]
          },
          {
            id: client.user.id,
            allow: [P.ViewChannel, P.SendMessages, P.ManageChannels]
          }
        ];

        if (STAFF_ROLE_ID) {
          permissions.push({
            id: STAFF_ROLE_ID,
            allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory]
          });
        }

        const channel = await interaction.guild.channels.create({
          name: `ticket-${interaction.user.username}`.slice(0, 90),
          type: ChannelType.GuildText,
          topic: `ticket-owner:${interaction.user.id}`,
          permissionOverwrites: permissions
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
        const ownerId = interaction.channel.topic?.replace("ticket-owner:", "");
        const isAdmin = interaction.memberPermissions?.has(P.ManageChannels);

        if (ownerId !== interaction.user.id && !isAdmin) {
          return interaction.reply({
            content: "❌ لا يمكنك إغلاق هذه التذكرة.",
            ephemeral: true
          });
        }

        await interaction.reply("🔒 سيتم حذف التذكرة بعد 5 ثوانٍ.");

        setTimeout(() => {
          interaction.channel.delete().catch(() => {});
        }, 5000);

        return;
      }
    }

    if (!interaction.isChatInputCommand()) return;

    const name = interaction.commandName;
    const guildId = interaction.guildId;

    if (name === "ping") {
      return interaction.reply(`🏓 سرعة البوت: ${client.ws.ping}ms`);
    }

    if (name === "help") {
      const embed = new EmbedBuilder()
        .setTitle("M7 | الأوامر")
        .setColor(0x5865F2)
        .setDescription(
          "**الإدارة:** `/ban` `/kick` `/timeout` `/untimeout` `/clear` `/lock` `/unlock`\n\n" +
          "**التذاكر:** `/ticket-panel` `/close-ticket`\n\n" +
          "**القيف أوي:** `/giveaway` `/reroll`\n\n" +
          "**الموسيقى:** `/play` `/pause` `/resume` `/skip` `/stop` `/queue` `/volume` `/leave`\n\n" +
          "**الإعدادات:** `/set-welcome` `/set-logs` `/set-autorole` `/protection`"
        );

      return interaction.reply({ embeds: [embed] });
    }

    if (name === "set-welcome") {
      const channel = interaction.options.getChannel("channel");
      WELCOME_CHANNEL_ID = channel.id;
      return interaction.reply(`✅ تم تحديد قناة الترحيب: ${channel}`);
    }

    if (name === "set-logs") {
      const channel = interaction.options.getChannel("channel");
      LOG_CHANNEL_ID = channel.id;
      return interaction.reply(`✅ تم تحديد قناة السجلات: ${channel}`);
    }

    if (name === "set-autorole") {
      const role = interaction.options.getRole("role");
      AUTO_ROLE_ID = role.id;
      return interaction.reply(`✅ تم تحديد الرتبة التلقائية: ${role}`);
    }

    if (name === "protection") {
      protectionEnabled = interaction.options.getBoolean("enabled");
      return interaction.reply(
        protectionEnabled ? "🛡️ تم تشغيل الحماية." : "⚠️ تم إيقاف الحماية."
      );
    }

    if (name === "ticket-panel") {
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
      const ownerId = interaction.channel.topic?.replace("ticket-owner:", "");
      const isAdmin = interaction.memberPermissions?.has(P.ManageChannels);

      if (ownerId !== interaction.user.id && !isAdmin) {
        return interaction.reply({
          content: "❌ لا يمكنك إغلاق هذه التذكرة.",
          ephemeral: true
        });
      }

      await interaction.reply("🔒 سيتم حذف التذكرة بعد 5 ثوانٍ.");

      setTimeout(() => {
        interaction.channel.delete().catch(() => {});
      }, 5000);

      return;
    }

    if (name === "giveaway") {
      const prize = interaction.options.getString("prize");
      const minutes = interaction.options.getInteger("minutes");
      const winnersCount = interaction.options.getInteger("winners");

      const message = await interaction.channel.send({
        embeds: [
          new EmbedBuilder()
            .setTitle("🎉 قيف أوي M7")
            .setDescription(
              `الجائزة: **${prize}**\nالفائزون: **${winnersCount}**\nالمدة: **${minutes} دقيقة**\n\nاضغط 🎉 للمشاركة.`
            )
            .setColor(0xF1C40F)
            .setTimestamp(Date.now() + minutes * 60000)
        ]
      });

      await message.react("🎉");

      giveaways.set(message.id, {
        channelId: interaction.channelId,
        prize,
        winners: winnersCount
      });

      setTimeout(() => endGiveaway(message.id), minutes * 60000);

      return interaction.reply({
        content: "✅ تم إنشاء القيف أوي.",
        ephemeral: true
      });
    }

    if (name === "reroll") {
      const id = interaction.options.getString("message_id");
      const data = endedGiveaways.get(id);

      if (!data) {
        return interaction.reply({
          content: "❌ لم أجد قيف أوي منتهياً بهذا الرقم.",
          ephemeral: true
        });
      }

      const channel = await client.channels.fetch(data.channelId);
      const message = await channel.messages.fetch(id);
      const reaction = message.reactions.cache.get("🎉");
      const users = reaction ? await reaction.users.fetch() : new Map();
      const pool = [...users.filter(user => !user.bot).values()];

      if (!pool.length) {
        return interaction.reply({
          content: "لا يوجد مشاركون.",
          ephemeral: true
        });
      }

      const winner = pool[Math.floor(Math.random() * pool.length)];

      return interaction.reply(`🎉 الفائز الجديد: ${winner}`);
    }

    const permissions = {
      ban: P.BanMembers,
      kick: P.KickMembers,
      timeout: P.ModerateMembers,
      untimeout: P.ModerateMembers,
      clear: P.ManageMessages,
      lock: P.ManageChannels,
      unlock: P.ManageChannels
    };

    if (permissions[name] && !interaction.memberPermissions?.has(permissions[name])) {
      return interaction.reply({
        content: "❌ ليس لديك الصلاحية المطلوبة.",
        ephemeral: true
      });
    }

    if (["ban", "kick", "timeout", "untimeout"].includes(name)) {
      const user = interaction.options.getUser("member");
      const member = await interaction.guild.members.fetch(user.id).catch(() => null);

      if (!member) {
        return interaction.reply({
          content: "❌ العضو غير موجود.",
          ephemeral: true
        });
      }

      if (member.id === interaction.user.id || member.id === client.user.id) {
        return interaction.reply({
          content: "❌ لا يمكنك اختيار نفسك أو البوت.",
          ephemeral: true
        });
      }

      if (name === "ban") {
        if (!member.bannable) {
          return interaction.reply("❌ لا أستطيع حظر هذا العضو.");
        }

        await member.ban({
          reason: interaction.options.getString("reason") || "بدون سبب"
        });

        return interaction.reply(`🔨 تم حظر ${user.tag}.`);
      }

      if (name === "kick") {
        if (!member.kickable) {
          return interaction.reply("❌ لا أستطيع طرد هذا العضو.");
        }

        await member.kick();
        return interaction.reply(`👢 تم طرد ${user.tag}.`);
      }

      if (name === "timeout") {
        const minutes = interaction.options.getInteger("minutes");

        if (!member.moderatable) {
          return interaction.reply("❌ لا أستطيع إسكات هذا العضو.");
        }

        await member.timeout(minutes * 60000);
        return interaction.reply(`🔇 تم إسكات ${user.tag} لمدة ${minutes} دقيقة.`);
      }

      if (name === "untimeout") {
        if (!member.moderatable) {
          return interaction.reply("❌ لا أستطيع فك الإسكات.");
        }

        await member.timeout(null);
        return interaction.reply(`🔊 تم فك الإسكات عن ${user.tag}.`);
      }
    }

    if (name === "clear") {
      const amount = interaction.options.getInteger("amount");
      const deleted = await interaction.channel.bulkDelete(amount, true);

      return interaction.reply({
        content: `🧹 تم حذف ${deleted.size} رسالة.`,
        ephemeral: true
      });
    }

    if (name === "lock" || name === "unlock") {
      const locked = name === "lock";

      await interaction.channel.permissionOverwrites.edit(
        interaction.guild.roles.everyone,
        { SendMessages: !locked }
      );

      return interaction.reply(
        locked ? "🔒 تم قفل القناة." : "🔓 تم فتح القناة."
      );
    }

    // ================= MUSIC COMMANDS =================

    if ([
      "play", "pause", "resume", "skip",
      "stop", "queue", "volume", "leave"
    ].includes(name)) {
      let state = musicQueues.get(guildId);

      if (name === "play") {
        const voiceChannel = interaction.member.voice.channel;

        if (!voiceChannel) {
          return interaction.reply({
            content: "❌ ادخل روم فويس أولاً.",
            ephemeral: true
          });
        }

        await interaction.deferReply();

        const song = await getSong(interaction.options.getString("song"));

        if (!song) {
          return interaction.editReply("❌ لم أجد الأغنية.");
        }

        if (!state) {
          const connection = joinVoiceChannel({
            channelId: voiceChannel.id,
            guildId,
            adapterCreator: interaction.guild.voiceAdapterCreator,
            selfDeaf: true
          });

          const player = createAudioPlayer();
          connection.subscribe(player);

          state = {
            connection,
            player,
            songs: [],
            volume: 0.5,
            resource: null,
            textChannel: interaction.channel
          };

          musicQueues.set(guildId, state);

          connection.on(VoiceConnectionStatus.Disconnected, () => {
            connection.destroy();
            musicQueues.delete(guildId);
          });

          player.on(AudioPlayerStatus.Idle, () => {
            if (musicQueues.get(guildId) !== state) return;

            if (state.songs.length) state.songs.shift();

            state.resource = null;
            playNext(guildId).catch(console.error);
          });

          player.on("error", error => console.error("Player error:", error));

          try {
            await entersState(connection, VoiceConnectionStatus.Ready, 20000);
          } catch {
            connection.destroy();
            musicQueues.delete(guildId);

            return interaction.editReply("❌ تعذر الاتصال بروم الفويس.");
          }
        }

        state.textChannel = interaction.channel;
        state.songs.push(song);

        if (
          state.player.state.status !== AudioPlayerStatus.Playing &&
          state.player.state.status !== AudioPlayerStatus.Buffering
        ) {
          playNext(guildId).catch(console.error);
        }

        return interaction.editReply(`✅ تمت إضافة **${song.title}** للقائمة.`);
      }

      if (!state) {
        return interaction.reply({
          content: "❌ لا توجد موسيقى تعمل.",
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
        state.player.stop(true);
        return interaction.reply("⏭️ تم تخطي الأغنية.");
      }

      if (name === "stop") {
        state.songs = [];
        state.player.stop(true);
        return interaction.reply("⏹️ تم إيقاف الموسيقى.");
      }

      if (name === "queue") {
        const list = state.songs
          .map((song, index) => `${index + 1}. ${song.title}`)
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

        return interaction.reply(`🔊 تم ضبط الصوت على ${amount}%.`);
      }

      if (name === "leave") {
        musicQueues.delete(guildId);
        state.songs = [];
        state.player.stop(true);
        state.connection.destroy();

        return interaction.reply("👋 خرجت من روم الفويس.");
      }
    }

  } catch (error) {
    console.error("Interaction error:", error);

    const response = {
      content: "❌ حدث خطأ أثناء تنفيذ الأمر.",
      ephemeral: true
    };

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(response).catch(() => {});
    } else {
      await interaction.reply(response).catch(() => {});
    }
  }
});

// ================= REGISTER AND LOGIN =================

(async () => {
  try {
    console.log("Registering M7 commands...");

    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      { body: commands }
    );

    console.log("Commands registered.");

    await client.login(TOKEN);
  } catch (error) {
    console.error("Startup error:", error);
  }
})();
