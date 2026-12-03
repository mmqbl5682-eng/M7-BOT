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
  AudioPlayerStatus,
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  entersState,
  VoiceConnectionStatus
} = require("@discordjs/voice");

const play = require("play-dl");

const TOKEN =
  process.env.DISCORD_TOKEN ||
  process.env.DISCORD_BOT_TOKEN ||
  process.env.BOT_TOKEN ||
  process.env.TOKEN;

const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = "1545516834504048744";

if (!TOKEN || !CLIENT_ID) {
  throw new Error("Missing bot credentials");
}

const P = PermissionFlagsBits;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates
  ]
});

const rest = new REST({ version: "10" }).setToken(TOKEN);

const musicQueues = new Map();
const giveaways = new Map();
const endedGiveaways = new Map();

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
      o.setName("amount").setDescription("عدد الرسائل")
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
    .setDescription("إنشاء قيف أوي")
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
    .setDescription("إعادة سحب قيف أوي")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addStringOption(o =>
      o.setName("message_id").setDescription("رقم رسالة القيف أوي")
        .setRequired(true)),

  new SlashCommandBuilder()
    .setName("play")
    .setDescription("تشغيل أغنية")
    .addStringOption(o =>
      o.setName("song").setDescription("اسم الأغنية أو رابطها")
        .setRequired(true)),

  ...["pause", "resume", "skip", "stop", "queue", "leave"].map(name =>
    new SlashCommandBuilder()
      .setName(name)
      .setDescription(`أمر الموسيقى: ${name}`)
  ),

  new SlashCommandBuilder()
    .setName("volume")
    .setDescription("تغيير مستوى الصوت")
    .addIntegerOption(o =>
      o.setName("amount").setDescription("من 1 إلى 100")
        .setMinValue(1).setMaxValue(100).setRequired(true))
].map(command => command.toJSON());async function getSong(input) {
  if (/^https?:\/\//i.test(input)) {
    return { url: input, title: input };
  }

  const results = await play.search(input, { limit: 1 });
  if (!results.length) return null;

  return {
    url: results[0].url,
    title: results[0].title
  };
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
    console.error("Music error:", error);
    state.songs.shift();
    playNext(guildId);
  }
}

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
        ? `🎉 الفائزون: ${winners.map(u => `<@${u.id}>`).join(" ")}\nالجائزة: **${data.prize}**`
        : "انتهى القيف أوي ولم يوجد مشاركون."
    );
  } catch (error) {
    console.error("Giveaway error:", error);
  }
}

client.once("ready", () => {
  console.log(`M7 Online: ${client.user.tag}`);
});

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isButton()) {
      if (interaction.customId === "open_ticket") {
        const existing = interaction.guild.channels.cache.find(
          channel =>
            channel.type === ChannelType.GuildText &&
            channel.topic === `ticket-owner:${interaction.user.id}`
        );

        if (existing) {
          return interaction.reply({
            content: `لديك تذكرة مفتوحة: ${existing}`,
            ephemeral: true
          });
        }

        const channel = await interaction.guild.channels.create({
          name: `ticket-${interaction.user.id}`,
          type: ChannelType.GuildText,
          topic: `ticket-owner:${interaction.user.id}`,
          permissionOverwrites: [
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
                P.ManageChannels,
                P.ReadMessageHistory
              ]
            }
          ]
        });

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("close_ticket")
            .setLabel("إغلاق التذكرة")
            .setEmoji("🔒")
            .setStyle(ButtonStyle.Danger)
        );

        await channel.send({
          content: `أهلاً <@${interaction.user.id}>، اكتب طلبك هنا.`,
          components: [row]
        });

        return interaction.reply({
          content: `✅ تم إنشاء التذكرة: ${channel}`,
          ephemeral: true
        });
      }

      if (interaction.customId === "close_ticket") {
        const ownerId = interaction.channel.topic?.replace(
          "ticket-owner:", ""
        );

        const isOwner = ownerId === interaction.user.id;
        const isAdmin = interaction.memberPermissions?.has(P.ManageChannels);

        if (!isOwner && !isAdmin) {
          return interaction.reply({
            content: "❌ لا يمكنك إغلاق هذه التذكرة.",
            ephemeral: true
          });
        }

        await interaction.reply("🔒 سيتم إغلاق التذكرة بعد 5 ثوانٍ.");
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
      return interaction.reply(
        `🏓 M7 يعمل! سرعة الاستجابة: ${client.ws.ping}ms`
      );
    }

    if (name === "help") {
      const embed = new EmbedBuilder()
        .setTitle("M7 | الأوامر")
        .setColor(0x5865F2)
        .setDescription(
          "**الإدارة:** `/ban` `/kick` `/timeout` `/untimeout` `/clear` `/lock` `/unlock`\n\n" +
          "**التذاكر:** `/ticket-panel` `/close-ticket`\n\n" +
          "**القيف أوي:** `/giveaway` `/reroll`\n\n" +
          "**الموسيقى:** `/play` `/pause` `/resume` `/skip` `/stop` `/queue` `/volume` `/leave`"
        );

      return interaction.reply({ embeds: [embed] });
    }    if (name === "ticket-panel") {
      const embed = new EmbedBuilder()
        .setTitle("🎫 الدعم الفني")
        .setDescription("اضغط الزر لفتح تذكرة مع الإدارة.")
        .setColor(0x5865F2);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("open_ticket")
          .setLabel("فتح تذكرة")
          .setEmoji("🎫")
          .setStyle(ButtonStyle.Success)
      );

      await interaction.channel.send({
        embeds: [embed],
        components: [row]
      });

      return interaction.reply({
        content: "✅ تم إنشاء لوحة التذاكر.",
        ephemeral: true
      });
    }

    if (name === "close-ticket") {
      const ownerId = interaction.channel.topic?.replace(
        "ticket-owner:", ""
      );

      const isOwner = ownerId === interaction.user.id;
      const isAdmin = interaction.memberPermissions?.has(P.ManageChannels);

      if (!ownerId || (!isOwner && !isAdmin)) {
        return interaction.reply({
          content: "❌ هذا الأمر يعمل داخل تذكرة تملكها أو تديرها.",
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
      const winners = interaction.options.getInteger("winners");

      const embed = new EmbedBuilder()
        .setTitle("🎉 قيف أوي M7")
        .setDescription(
          `الجائزة: **${prize}**\n` +
          `عدد الفائزين: **${winners}**\n` +
          `المدة: **${minutes} دقيقة**\n\n` +
          "اضغط 🎉 للمشاركة!"
        )
        .setColor(0xF1C40F)
        .setTimestamp(Date.now() + minutes * 60000);

      const message = await interaction.channel.send({
        embeds: [embed]
      });

      await message.react("🎉");

      giveaways.set(message.id, {
        channelId: interaction.channelId,
        prize,
        winners
      });

      setTimeout(() => {
        endGiveaway(message.id);
      }, minutes * 60000);

      return interaction.reply({
        content: "✅ تم إنشاء القيف أوي!",
        ephemeral: true
      });
    }

    if (name === "reroll") {
      const messageId = interaction.options.getString("message_id");
      const data = endedGiveaways.get(messageId);

      if (!data) {
        return interaction.reply({
          content: "❌ لم أجد قيف أوي منتهياً بهذا الرقم.",
          ephemeral: true
        });
      }

      const channel = await client.channels.fetch(data.channelId);
      const message = await channel.messages.fetch(messageId);
      const reaction = message.reactions.cache.get("🎉");

      const users = reaction
        ? await reaction.users.fetch()
        : new Map();

      const pool = [...users.filter(user => !user.bot).values()];

      if (!pool.length) {
        return interaction.reply({
          content: "لا يوجد مشاركون لإعادة السحب.",
          ephemeral: true
        });
      }

      const winner = pool[Math.floor(Math.random() * pool.length)];

      return interaction.reply(
        `🎉 الفائز الجديد: <@${winner.id}> — الجائزة: **${data.prize}**`
      );
    }    const permissions = {
      ban: P.BanMembers,
      kick: P.KickMembers,
      timeout: P.ModerateMembers,
      untimeout: P.ModerateMembers,
      clear: P.ManageMessages,
      lock: P.ManageChannels,
      unlock: P.ManageChannels
    };

    if (permissions[name]) {
      if (!interaction.memberPermissions?.has(permissions[name])) {
        return interaction.reply({
          content: "❌ ليس لديك الصلاحية المطلوبة.",
          ephemeral: true
        });
      }

      const botMember = await interaction.guild.members.fetchMe();

      if (!botMember.permissions.has(permissions[name])) {
        return interaction.reply({
          content: "❌ البوت لا يملك الصلاحية المطلوبة.",
          ephemeral: true
        });
      }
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
          return interaction.reply({
            content: "❌ لا أستطيع حظر هذا العضو بسبب ترتيب الرتب.",
            ephemeral: true
          });
        }

        await member.ban({
          reason: interaction.options.getString("reason") || "بدون سبب"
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
          interaction.options.getString("reason") || "بدون سبب"
        );

        return interaction.reply(`👢 تم طرد ${user.tag}.`);
      }

      if (name === "timeout") {
        if (!member.moderatable) {
          return interaction.reply({
            content: "❌ لا أستطيع إسكات هذا العضو بسبب ترتيب الرتب.",
            ephemeral: true
          });
        }

        const minutes = interaction.options.getInteger("minutes");
        await member.timeout(minutes * 60000);

        return interaction.reply(
          `🔇 تم إسكات ${user.tag} لمدة ${minutes} دقيقة.`
        );
      }

      if (name === "untimeout") {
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

        const song = await getSong(
          interaction.options.getString("song")
        );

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
            songs: [],
            volume: 0.5,
            textChannel: interaction.channel,
            resource: null
          };

          musicQueues.set(guildId, state);

          player.on(AudioPlayerStatus.Idle, () => {
            const current = musicQueues.get(guildId);
            if (!current) return;

            current.songs.shift();
            playNext(guildId);
          });

          player.on("error", error => {
            console.error("Player error:", error);
          });
        }

        state.songs.push(song);

        if (state.songs.length === 1) {
          playNext(guildId);
        }

        return interaction.editReply(
          `✅ تمت إضافة **${song.title}** إلى قائمة التشغيل.`
        );
      }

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
        return interaction.reply("▶️ تمت متابعة الموسيقى.");
      }

      if (name === "skip") {
        state.player.stop();
        return interaction.reply("⏭️ تم تخطي الأغنية.");
      }

      if (name === "stop") {
        state.songs = [];
        state.player.stop();
        return interaction.reply("⏹️ تم إيقاف قائمة التشغيل.");
      }

      if (name === "queue") {
        const list = state.songs
          .slice(0, 10)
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
        state.songs = [];
        state.player.stop();
        state.connection.destroy();
        musicQueues.delete(guildId);

        return interaction.reply("👋 خرج M7 من الفويس.");
      }
    }

  } catch (error) {
    console.error("M7 Error:", error);

    const reply = {
      content: "❌ حدث خطأ. افحص صلاحيات البوت وسجلات التشغيل.",
      ephemeral: true
    };

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(reply).catch(() => {});
    } else {
      await interaction.reply(reply).catch(() => {});
    }
  }
});

async function start() {
  console.log("Registering M7 commands...");

  await rest.put(
    Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
    { body: commands }
  );

  console.log("M7 commands registered!");
  await client.login(TOKEN);
}

start().catch(error => {
  console.error("M7 startup error:", error);
  process.exit(1);
});
