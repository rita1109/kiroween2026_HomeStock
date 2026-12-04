/**
 * レシート画像の前処理（純粋関数）。送る前に、端末の上でコントラストを整えて、文字を読み取りやすくする。
 *
 * 傾き補正や二値化（しきい値処理）は、レシートの種類によって、かえって読めなくなることがあるので行わない。
 * 「グレースケールにして、明るさの範囲を引き伸ばす」だけにとどめ、すでに十分なコントラストの画像や、
 * ほぼ単色の画像は、壊さない。
 */

/** ヒストグラムの両端で切り捨てる割合（極端な白飛び・黒つぶれの画素に、引き伸ばしが引きずられないようにする） */
const CLIP_RATIO = 0.01;
/** この幅より狭い（ほぼ単色）ときは、引き伸ばさない。ノイズを増幅して、かえって読めなくなるため */
const MIN_RANGE = 24;
/** すでにこの範囲まで使っている画像は、引き伸ばさない */
const ALREADY_WIDE_LOW = 8;
const ALREADY_WIDE_HIGH = 247;

/**
 * RGBA の画素（ImageData.data）を、その場で書き換える。アルファ値は変えない。
 * @returns 引き伸ばしを行ったか（グレースケール化だけのときは false）
 */
export function enhanceContrast(data: Uint8ClampedArray): boolean {
  const pixelCount = Math.floor(data.length / 4);
  if (pixelCount === 0) return false;

  // グレースケールにして、輝度のヒストグラムを作る
  const histogram = new Uint32Array(256);
  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    const gray = Math.round(0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]);
    data[o] = data[o + 1] = data[o + 2] = gray;
    histogram[gray]++;
  }

  // 下位・上位の CLIP_RATIO を除いた、明るさの範囲
  const clip = Math.floor(pixelCount * CLIP_RATIO);
  let low = 0;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += histogram[v];
    if (acc > clip) {
      low = v;
      break;
    }
  }
  let high = 255;
  acc = 0;
  for (let v = 255; v >= 0; v--) {
    acc += histogram[v];
    if (acc > clip) {
      high = v;
      break;
    }
  }

  const range = high - low;
  if (range < MIN_RANGE) return false; // ほぼ単色
  if (low <= ALREADY_WIDE_LOW && high >= ALREADY_WIDE_HIGH) return false; // すでに十分

  // low〜high を 0〜255 に引き伸ばす（範囲の外は端に丸める）
  const lookup = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    lookup[v] = Math.round(((v - low) * 255) / range);
  }
  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    const stretched = lookup[data[o]];
    data[o] = data[o + 1] = data[o + 2] = stretched;
  }
  return true;
}
