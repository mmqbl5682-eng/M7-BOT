
const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  REST,
  Routes,
  PermissionFlagsBits
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const OWNER_ID = process.env.OWNER_ID;

const command = new SlashCommandBuilder()
  .setName('broadcast')
  .setDescription('إرسال رسالة لأعضاء السيرفر')
  .addStringOption(option =>
    option
      .setName('message')
      .setDescription('اكتب الرسالة')
      .setRequired(true)
  )
  .setDefaultMemberPermissions(
    PermissionFlagsBits.Administrator
  );

client.once('ready', async () => {
  console.log(`رنو يعمل باسم ${client.user.tag}`);

  const rest = new REST({ version: '10' }).setToken(TOKEN);

  await rest.put(
    Routes.applicationCommands(CLIENT_ID),
    { body: [command.toJSON()] }
  );

  console.log('تم تسجيل أمر broadcast');
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== 'broadcast') return;

  if (interaction.user.id !== OWNER_ID) {
    return interaction.reply({
      content: 'ليس لديك صلاحية استخدام هذا الأمر.',
      ephemeral: true
    });
  }

  const message = interaction.options.getString('message');

  await interaction.reply({
    content: 'بدأ إرسال الرسائل للأعضاء الذين يسمحون باستقبالها.',
    ephemeral: true
  });

  const members = await interaction.guild.members.fetch();

  let sent = 0;
  let failed = 0;

  for (const member of members.values()) {
    if (member.user.bot) continue;

    try {
      await member.send(message);
      sent++;
    } catch {
      failed++;
    }

    await new Promise(resolve => setTimeout(resolve, 1500));
  }

  await interaction.followUp({
    content: `انتهى الإرسال.\nنجح: ${sent}\nتعذر الإرسال: ${failed}`,
    ephemeral: true
  });
});

client.login(TOKEN);

