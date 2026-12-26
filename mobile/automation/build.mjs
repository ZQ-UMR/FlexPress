// 使用当前HBuilderX随附的编译器，输出Web预览或App资源；不连接手机、不上传云打包。
import {spawnSync} from 'node:child_process';
import {existsSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const hx=process.env.FLEXPRESS_HX;
if(!hx) throw Error('Set FLEXPRESS_HX to the HBuilderX installation directory');
const compiler=hx+'/plugins/uniapp-cli-vite/node_modules/@dcloudio/vite-plugin-uni/bin/uni.js';
const target=process.argv[2]||'h5';if(!['h5','app'].includes(target))throw Error('Only h5/app targets are supported');
if(!existsSync(compiler))throw Error('未找到HBuilderX编译器，可设置FLEXPRESS_HX为安装目录');
const output=path.join(root,'unpackage','dist','build',target);
// Explicitly use the installed compiler config, so its uni-app plugin is always applied.
const env={...process.env,UNI_PROJECT_TYPE:'hbuilder',RUN_BY_HBUILDERX:'1',UNI_INPUT_DIR:root,UNI_OUTPUT_DIR:output,UNI_HBUILDERX_PLUGINS:hx+'/plugins',UNI_CLI_CONTEXT:hx+'/plugins/uniapp-cli-vite'};
const result=spawnSync(hx+'/plugins/node/node.exe',[compiler,'build','-p',target,'--config',hx+'/plugins/uniapp-cli-vite/vite.config.js'],{cwd:root,env,encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024});
mkdirSync(path.join(root,'checks'),{recursive:true});writeFileSync(path.join(root,'checks',`build-${target}.log`),(result.stdout||'')+(result.stderr||''));
process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');
const log=(result.stdout||'')+(result.stderr||'');
const failed=!!result.error||!!result.status||/(^|\n)(?:Error:|error during build|Build failed)|\[vite\].*failed/i.test(log)||!existsSync(output);
process.exit(failed?1:0);
