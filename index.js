
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder
} = require("discord.js");

const TOKEN =
  process.env.DISCORD_TOKEN ||
  process.env.DISCORD_BOT_TOKEN ||
  process.env.BOT_TOKEN ||
  process.env.TOKEN;

const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = "1545516834504048744";

if (!TOKEN) {
  throw new Error("TOKEN_NOT_FOUND");
}

if (!CLIENT_ID) {
  throw new Error("CLIENT_ID_NOT_FOUND");
}

const commands = [
  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check M7 bot response"),

  new SlashCommandBuilder()
    .setName("help")
    .setDescription("Show M7 commands")
];

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const rest = new REST({ version: "10" }).setToken(TOKEN);

client.once("ready", () => {
  console.log(`M7 is online as ${client.user.tag}`);
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === "ping") {
      await interaction.reply("🏓 M7 is online!");
    }

    if (interaction.commandName === "help") {
      const embed = new EmbedBuilder()
        .setTitle("M7 Bot Commands")
        .setDescription("/ping - Check status\n/help - Show commands")
        .setColor(0x5865F2);

      await interaction.reply({ embeds: [embed] });
    }
  } catch (error) {
    console.error("Command error:", error);
  }
});

async function start() {
  console.log("Registering M7 commands...");

  await rest.put(
    Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
    {
      body: commands.map(command => command.toJSON())
    }
  );

  console.log("M7 commands registered successfully!");

  await client.login(TOKEN);
}

start().catch(error => {
  console.error("M7 startup error:", error);
  process.exit(1);
});
