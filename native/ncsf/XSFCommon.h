// (Digi-Deck) the one helper SSEQPlayer uses from in_xsf's framework XSFCommon.h
#pragma once
#include <cmath>
#include <limits>
#include <type_traits>
template<typename T> inline typename std::enable_if_t<std::is_floating_point_v<T>, bool> fEqual(T x, T y, int N = 1)
{
  T diff = std::abs(x - y), tolerance = N * std::numeric_limits<T>::epsilon();
  return diff <= tolerance * std::abs(x) && diff <= tolerance * std::abs(y);
}
