const path = require('path');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const ContextReplacementPlugin = require("webpack/lib/ContextReplacementPlugin")

const webpackHelper = require('../../scripts/webpack-helper');

const rootDir = __dirname;

module.exports = {
    mode: 'production',
    entry: [path.resolve(rootDir, 'src/electron-main.ts')],
    output: {
        path: rootDir + "/dist",
        filename: "electron-main.js"
    },
    target: 'electron42.4-main',
    experiments: {
        outputModule: true,
    },
    externalsType: 'module',
    externals: {
        "node-hid": "node-hid",
        "serialport": "serialport",
    },
    devtool: 'source-map',
    resolve: {
        extensions: ['.webpack.js', '.web.js', '.ts', '.js'],
        modules: ["node_modules"],
        mainFields: ["main", "module"]
    },
    module: {
        rules: [
            { test: /\.tsx?$/, loader: 'ts-loader' , exclude: /node_modules/},
        ]
    },
    plugins: [
        new CopyWebpackPlugin({
            patterns: [
                {
                    from: 'src/images',
                    to: 'images'
                },
                {
                    from: 'src/manifest.json',
                    to: 'manifest.json'
                },
                {
                    from: 'src/package.json',
                    to: 'package.json'
                },
                {
                    from: 'src/preload.js',
                    to: 'preload.js'
                },
                {
                    from: 'src/layer-osd-preload.js',
                    to: 'layer-osd-preload.js'
                },
                {
                    from: 'src/layer-osd.html',
                    to: 'layer-osd.html'
                },
                {
                    from: 'src/layer-osd-editor.html',
                    to: 'layer-osd-editor.html'
                }
            ]
        }),
        new ContextReplacementPlugin(
            // The (\\|\/) piece accounts for path separators in *nix and Windows
            /angular(\\|\/)core(\\|\/)@angular/,
            webpackHelper.root(__dirname, './src') // location of your src
        )
    ],
}
