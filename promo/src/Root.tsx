import { Composition } from 'remotion';
import { Trailer } from './Trailer';
import { TrailerVertical } from './TrailerVertical';
export const Root = () => <>
  <Composition id="Trailer" component={Trailer} durationInFrames={1800} fps={30} width={1920} height={1080} />
  <Composition id="TrailerVertical" component={TrailerVertical} durationInFrames={1800} fps={30} width={1080} height={1920} />
</>;
