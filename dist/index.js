#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { execFile } from "child_process";
import { promisify } from "util";
const execFileAsync = promisify(execFile);
// Default ykman path; override via YKMAN_PATH env var
const YKMAN_PATH = process.env.YKMAN_PATH || "ykman";
// Run a ykman command and return stdout
async function runYkman(args) {
    try {
        const { stdout } = await execFileAsync(YKMAN_PATH, args, { timeout: 10000 });
        return stdout.trim();
    }
    catch (err) {
        const error = err;
        const message = error.stderr || error.message || "Unknown ykman error";
        throw new Error(`ykman failed: ${message}`);
    }
}
// Create the MCP server
const server = new McpServer({
    name: "mcp-server-yubikey",
    version: "1.0.0",
});
// Tool 1: List connected YubiKeys
server.tool("yubikey-list", "List all connected YubiKeys with serial numbers", {}, async () => {
    try {
        const output = await runYkman(["list", "--serials"]);
        if (!output) {
            return { content: [{ type: "text", text: "No YubiKeys detected." }] };
        }
        const lines = output.split("\n").filter((l) => l.trim());
        return {
            content: [
                {
                    type: "text",
                    text: `Found ${lines.length} YubiKey(s):\n${lines.join("\n")}`,
                },
            ],
        };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Tool 2: Get detailed info about a YubiKey
server.tool("yubikey-info", "Get detailed information about a connected YubiKey (serial, firmware, model, interfaces, applications)", {
    serial: z
        .string()
        .optional()
        .describe("Serial number of the YubiKey. Omit if only one key is connected."),
}, async ({ serial }) => {
    try {
        const cmd = serial ? ["--device", serial, "info"] : ["info"];
        const output = await runYkman(cmd);
        return { content: [{ type: "text", text: output }] };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Tool 3: FIDO2 applet status
server.tool("yubikey-fido-info", "Get FIDO2 applet status: PIN set, credentials stored, remaining retries", {
    serial: z
        .string()
        .optional()
        .describe("Serial number of the YubiKey. Omit if only one key is connected."),
}, async ({ serial }) => {
    try {
        const cmd = serial ? ["--device", serial, "fido", "info"] : ["fido", "info"];
        const output = await runYkman(cmd);
        return { content: [{ type: "text", text: output }] };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Tool 4: List FIDO2 resident credentials
server.tool("yubikey-fido-credentials", "List FIDO2 resident credentials (passkeys) stored on the YubiKey. Requires PIN.", {
    serial: z
        .string()
        .optional()
        .describe("Serial number of the YubiKey. Omit if only one key is connected."),
    pin: z.string().describe("FIDO2 PIN for the YubiKey (required to read credentials)"),
}, async ({ serial, pin }) => {
    try {
        const cmd = serial
            ? ["--device", serial, "fido", "credentials", "list", "--pin", pin]
            : ["fido", "credentials", "list", "--pin", pin];
        const output = await runYkman(cmd);
        if (!output) {
            return { content: [{ type: "text", text: "No resident credentials found." }] };
        }
        return { content: [{ type: "text", text: output }] };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Tool 5: OTP slot configuration
server.tool("yubikey-otp-info", "Get OTP slot configuration (Slot 1 and Slot 2 status)", {
    serial: z
        .string()
        .optional()
        .describe("Serial number of the YubiKey. Omit if only one key is connected."),
}, async ({ serial }) => {
    try {
        const cmd = serial ? ["--device", serial, "otp", "info"] : ["otp", "info"];
        const output = await runYkman(cmd);
        return { content: [{ type: "text", text: output }] };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Tool 6: PIV application status
server.tool("yubikey-piv-info", "Get PIV (smart card) application status: management key type, PIN/PUK retries, certificate slots in use", {
    serial: z
        .string()
        .optional()
        .describe("Serial number of the YubiKey. Omit if only one key is connected."),
}, async ({ serial }) => {
    try {
        const cmd = serial ? ["--device", serial, "piv", "info"] : ["piv", "info"];
        const output = await runYkman(cmd);
        return { content: [{ type: "text", text: output }] };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Tool 7: PIV key metadata for a specific slot
server.tool("yubikey-piv-keys-info", "Get private key metadata for a PIV slot: key type, origin (generated vs imported), PIN policy, touch policy", {
    serial: z
        .string()
        .optional()
        .describe("Serial number of the YubiKey. Omit if only one key is connected."),
    slot: z
        .string()
        .describe("PIV slot to query (e.g. 9a for Authentication, 9c for Digital Signature, 9d for Key Management, 9e for Card Authentication)"),
}, async ({ serial, slot }) => {
    try {
        const cmd = serial
            ? ["--device", serial, "piv", "keys", "info", slot]
            : ["piv", "keys", "info", slot];
        const output = await runYkman(cmd);
        return { content: [{ type: "text", text: output }] };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Tool 8: OpenPGP application status
server.tool("yubikey-openpgp-info", "Get OpenPGP application status: key slots, touch policies, signature count", {
    serial: z
        .string()
        .optional()
        .describe("Serial number of the YubiKey. Omit if only one key is connected."),
}, async ({ serial }) => {
    try {
        const cmd = serial ? ["--device", serial, "openpgp", "info"] : ["openpgp", "info"];
        const output = await runYkman(cmd);
        return { content: [{ type: "text", text: output }] };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Tool 9: FIDO2 fingerprints list (biometric keys)
server.tool("yubikey-fido-fingerprints", "List enrolled fingerprints on a YubiKey Bio. Requires PIN.", {
    serial: z
        .string()
        .optional()
        .describe("Serial number of the YubiKey. Omit if only one key is connected."),
    pin: z.string().describe("FIDO2 PIN for the YubiKey (required to list fingerprints)"),
}, async ({ serial, pin }) => {
    try {
        const cmd = serial
            ? ["--device", serial, "fido", "fingerprints", "list", "--pin", pin]
            : ["fido", "fingerprints", "list", "--pin", pin];
        const output = await runYkman(cmd);
        if (!output) {
            return { content: [{ type: "text", text: "No fingerprints enrolled." }] };
        }
        return { content: [{ type: "text", text: output }] };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Tool 10: OpenPGP key metadata
server.tool("yubikey-openpgp-keys-info", "Get metadata about an OpenPGP key slot: key type, fingerprint, creation date", {
    serial: z
        .string()
        .optional()
        .describe("Serial number of the YubiKey. Omit if only one key is connected."),
    key: z
        .string()
        .describe("OpenPGP key slot to query: sig (signature), enc (encryption), aut (authentication), or att (attestation)"),
}, async ({ serial, key }) => {
    try {
        const cmd = serial
            ? ["--device", serial, "openpgp", "keys", "info", key]
            : ["openpgp", "keys", "info", key];
        const output = await runYkman(cmd);
        return { content: [{ type: "text", text: output }] };
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
    }
});
// Start the server
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
}
main().catch((err) => {
    console.error("Server failed to start:", err);
    process.exit(1);
});
