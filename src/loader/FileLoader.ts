import { LoaderBase } from './LoaderBase';
import { LoaderFunctions } from './LoaderFunctions';
import { ParserBase } from './parser/ParserBase';
import { Ctor, Parser } from "../util/Global";
import { ParserFormat } from './parser/ParserFormat';
import { EngineContext } from '../core/EngineContext';

/**
 * @internal
 * @group Loader
 */
export class FileLoader extends LoaderBase {
    /**
     * Load the file from the URL
     * @param url file URL
     * @param c File parser
     * @param loaderFunctions loader callback
     * @see LoaderFunctions
     * @returns
     */
    public async load<T extends ParserBase>(url: string, c: Parser<T>, loaderFunctions?: LoaderFunctions, userData?: any): Promise<T> {
        // parsers create engine resources after network awaits: keep running inside the engine that started the load
        const ctx = EngineContext.current;
        switch (c.format) {
            case ParserFormat.BIN:
                {
                    return new Promise(async (succ, fail) => {
                        this.loadBinData(url, loaderFunctions).then(async (data) => {
                            ctx.activate();
                            let parser = new c();
                            parser.userData = userData;
                            parser.baseUrl = this.baseUrl;
                            parser.initUrl = url;
                            await parser.parseBuffer(data);
                            ctx.activate();
                            if (parser.verification()) {
                                succ(parser);
                            } else {
                                throw new Error('parser error');
                            }
                        }).catch((e) => {
                            fail(e);
                        })
                    });
                }
            case ParserFormat.JSON:
                {
                    return new Promise((succ, fail) => {
                        this.loadJson(url, loaderFunctions)
                            .then(async (ret) => {
                                ctx.activate();
                                let parser = new c();
                                parser.userData = userData;
                                parser.baseUrl = this.baseUrl;
                                parser.initUrl = url;
                                parser.loaderFunctions = loaderFunctions;
                                await parser.parseJson(ret);
                                ctx.activate();
                                succ(parser);
                            })
                            .catch((e) => {
                                fail(e);
                            });
                    });
                }
            case ParserFormat.TEXT:
                {
                    return new Promise((succ, fail) => {
                        this.loadTxt(url, loaderFunctions)
                            .then(async (ret) => {
                                ctx.activate();
                                let parser = new c();
                                parser.userData = userData;
                                parser.baseUrl = this.baseUrl;
                                parser.initUrl = url;
                                parser.loaderFunctions = loaderFunctions;
                                if (!ret[`data`]) {
                                    fail(`text load is empty!`);
                                } else {
                                    await parser.parseString(ret[`data`]);
                                    ctx.activate();
                                    succ(parser);
                                }
                            })
                            .catch((e) => {
                                fail(e);
                            });
                    });
                }
            default:
                break;
        }
    }
}
