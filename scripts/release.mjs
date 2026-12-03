import { exec, execFile, execSync } from 'node:child_process';

import getGithubTag from './get-github-tag.mjs';

const __dirname = import.meta.dirname;
const TEST_BUILD = process.env.TEST_BUILD; // set true if you would like to test on your local machine

// electron-builder security override.
// Need if wanna create test release build from PR
process.env.PUBLISH_FOR_PULL_REQUEST = TEST_BUILD;

if (!process.env.CI && !TEST_BUILD) {
    console.error('Create release only on CI server');
    process.exit(1);
}

const isCI = process.env.CI;
const githubRef = process.env.GITHUB_REF;
const gitTag = getGithubTag();
const githubEventName = process.env.GITHUB_EVENT_NAME;
const repoName = process.env.GITHUB_REPOSITORY;

console.log({ gitTag, isCI, repoName, githubRef, githubEventName });

const isReleaseCommit = TEST_BUILD || isCI && repoName === 'UltimateHackingKeyboard/agent';

// eSigner bills per signing: 240 signings a year on tier 1, and one Windows build
// signs 20 times. Sign only what is actually published, otherwise a handful of CI
// runs burns the whole annual quota.
const shouldSign = isReleaseCommit && (Boolean(gitTag) || process.env.SIGN_ALWAYS === 'true');

import fs from 'node:fs';
import path from 'node:path';
import {setTimeout} from 'node:timers/promises';
import builder from 'electron-builder';
import pThrottle from 'p-throttle';
import pRetry from 'p-retry';

const Platform = builder.Platform;
const electron_build_folder = path.join(__dirname, '../packages/uhk-agent/dist');

let target = '';
let artifactName = 'UHK.Agent-${version}-${os}';
let extraResources = [];

if (process.platform === 'darwin') {
    // https://github.com/lidel/electron-builder/blob/master/docs/configuration/mac.md
    // Use default target to create dmg and zip artifact. Zip needed to Squirrel.Mac auto update
    target = Platform.MAC.createTarget('default', builder.Arch.universal);
    artifactName += '.${ext}';
} else if (process.platform === 'win32') {
    target = Platform.WINDOWS.createTarget('nsis', builder.Arch.ia32, builder.Arch.x64);
    // No ${arch} in the name: NSIS then builds only the universal installer that
    // carries both architectures, instead of that one plus an installer per arch.
    artifactName += '.${ext}';
} else if (process.platform === 'linux') {
    target = Platform.LINUX.createTarget('AppImage');
    artifactName += '-${arch}.${ext}';
    extraResources.push('rules/setup-rules.sh');
    extraResources.push('rules/50-uhk60.rules');
} else {
    console.error(`I dunno how to publish a release for ${process.platform} :(`);
    process.exit(1);
}

let macCertificatePath;

if (process.env.CERT_IV && process.env.CERT_KEY) {
    if (process.platform === 'darwin' && isReleaseCommit) {
        const encryptedFile = path.join(__dirname, './certs/mac-cert.p12.enc');
        macCertificatePath = path.join(__dirname, './certs/mac-cert.p12');
        exec(`openssl aes-256-cbc -K $CERT_KEY -iv $CERT_IV -in ${encryptedFile} -out ${macCertificatePath} -d`);
    }
    else {
        console.info('Not decrypting certificate for non-official repo.')
    }
} else {
    console.info('CERT_IV and CERT_KEY env variables are not set. Skipping certificate decryption.');
}

const rootJsonPath = path.join(__dirname, '../package.json');
const rootJsonContent = fs.readFileSync(rootJsonPath, {encoding: 'utf8'});
const rootJson = JSON.parse(rootJsonContent);
update2ndPackageJson(rootJson);

// Add firmware to extra resources
const extractedFirmwareDir = path.join(__dirname, '../tmp/packages');
extraResources.push({ from: extractedFirmwareDir, to: 'packages/' });
extraResources.push({ from: path.join(__dirname, '../tmp/smart-macro-docs'), to: 'smart-macro-docs/' });

const APPLE_TEAM_ID = 'CMXCBCFHDG'
process.env.APPLE_TEAM_ID = APPLE_TEAM_ID

let winSigntoolOptions

if (shouldSign) {
    winSigntoolOptions = {
        publisherName: 'ULTIMATE GADGET LABORATORIES KFT.',
        // electron-builder defaults to ['sha1', 'sha256'] and calls the sign hook
        // once per hash, so every file would be signed (and billed) twice. SHA-1
        // signatures only matter for Windows 7, which Electron 43 does not support.
        signingHashAlgorithms: ['sha256'],
        sign: configuration => esignerSign(configuration.path),
    }
}

release()
    .then(() => {
        console.log('Packing success.');
    })
    .catch((error) => {
        console.error(error);
        process.exit(1);
    })

async function release () {
    return builder.build({
        publish: "onTag",
        targets: target,
        config: {
            afterPack,
            directories: {
                app: electron_build_folder
            },
            appId: 'com.ultimategadgetlabs.agent',
            npmRebuild: false,
            productName: 'UHK Agent',
            mac: {
                category: 'public.app-category.utilities',
                extraResources,
                identity: APPLE_TEAM_ID,
                cscLink: macCertificatePath,
                hardenedRuntime: true,
                gatekeeperAssess: false,
                entitlements: path.join(__dirname, 'entitlements.mac.plist'),
                entitlementsInherit: path.join(__dirname, 'entitlements.mac.plist'),
                x64ArchFiles: '**/node-hid/**'
            },
            win: {
                extraResources,
                signtoolOptions: winSigntoolOptions,
            },
            linux: {
                extraResources
            },
            nsis: {
              oneClick: false,
            },
            publish: 'github',
            artifactName,
            files: [
                '**/*'
            ],
            toolsets: {
                // Use statically linked AppImage to prevent the installation of libfuse2 on newer linux distros
                appimage: '1.0.3',
            },
            releaseInfo: {
                releaseNotes: getReleaseNotes()
            }
        },
    })
}

function update2ndPackageJson(rootJson) {
    const jsonPath = path.join(__dirname, '../packages/uhk-agent/dist/package.json');
    const jsonFileContent = fs.readFileSync(jsonPath, {encoding: 'utf8'});
    const json = JSON.parse(jsonFileContent);

    json.version = rootJson.version;
    fs.writeFileSync(jsonPath, JSON.stringify(json, null, 2), {encoding: 'utf8'});
}

async function afterPack(context) {
    if (process.platform !== 'linux')
        return;

    const chromeSandbox = path.join(context.appOutDir, 'chrome-sandbox');

    fs.chmodSync(chromeSandbox, '4755')
}

function getReleaseNotes() {
    if(!gitTag) {
        return
    }

    const version = gitTag.slice(1)
    const changeLogPath = path.join(__dirname, '..', 'CHANGELOG.md');
    const changelogContent = fs.readFileSync(changeLogPath, { encoding: 'utf8' });
    const lines = changelogContent.split('\n');

    let capturing = false;
    const result = [];

    for (const line of lines) {
        if (line.match(new RegExp(`^## \\[${version}\\]`))) {
            capturing = true;
            result.push(line);
        } else if (line.match(/^## \[/) && capturing) {
            break; // Stop when we hit the next section
        } else if (capturing) {
            result.push(line);
        }
    }

    return result
        .slice(2)
        .join('\n');
}


// sign only 1 file in every 2 sec, SSL.com also rate limits the signing API
const throttleCodeSign = pThrottle({
    limit: 1,
    interval: 2000
});

const esignerSign = throttleCodeSign(async (filePath) => {
    const {
        ES_USERNAME,
        ES_PASSWORD,
        ES_CREDENTIAL_ID,
        ES_TOTP_SECRET,
        CODE_SIGN_TOOL_PATH,
    } = process.env;

    if (!ES_USERNAME) {
        console.log('Skipping code signing, no environment variables set for that.');
        return;
    }

    const codeSignToolPath = CODE_SIGN_TOOL_PATH || path.join(__dirname, 'codesigntool');
    const javaPath = path.join(codeSignToolPath, 'jdk-11.0.2', 'bin', 'java.exe');
    const jarDirectory = path.join(codeSignToolPath, 'jar');
    const jarName = fs.readdirSync(jarDirectory)
        .find(fileName => fileName.startsWith('code_sign_tool-') && fileName.endsWith('.jar'));

    if (!jarName) {
        throw new Error(`Cannot find the CodeSignTool jar in ${jarDirectory}`);
    }

    return pRetry(() => new Promise((resolve, reject) => {
        console.log('Signing file', filePath);
        const args = [
            '-jar', path.join(jarDirectory, jarName),
            'sign',
            `-username=${ES_USERNAME}`,
            `-password=${ES_PASSWORD}`,
            `-credential_id=${ES_CREDENTIAL_ID}`,
            `-totp_secret=${ES_TOTP_SECRET}`,
            `-input_file_path=${filePath}`,
            '-override=true',
        ];

        // execFile, so the password and the TOTP secret never go through a shell
        execFile(javaPath, args, { windowsHide: true }, (e, stdout, stderr) => {
            if (e instanceof Error) {
                console.error(e);
                return reject(e);
            }

            if (stderr) {
                console.error(stderr);
            }

            if (/code signed successfully/i.test(stdout)) {
                console.log(stdout);
                return resolve();
            }

            return reject(new Error(stdout || stderr || 'CodeSignTool produced no output'));
        })
    }),
        {
        retries: 5,
        onFailedAttempt: async ({error, attemptNumber, retriesLeft, retriesConsumed}) => {
            console.log('Signing file failed', filePath);
            console.log(`Attempt ${attemptNumber} failed. ${retriesLeft} retries left. ${retriesConsumed} retries consumed.`);
            console.error(error);

            console.log('wait 5 sec before retry');
            await setTimeout(5000);
        },
    })
})
